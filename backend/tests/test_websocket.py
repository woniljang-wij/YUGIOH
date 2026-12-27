import json
import sys
import threading
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from simple_websocket import Client as WsClientConn, ConnectionClosed
from werkzeug.serving import make_server

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import app as app_mod  # noqa: E402
from ws_hub import RealtimeWebSocketHub  # noqa: E402


class _FakeConn:
    def __init__(self, users_by_id):
        self.users_by_id = users_by_id

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def cursor(self):
        return _FakeCursor(self.users_by_id)

    def commit(self):
        return None


class _FakeCursor:
    def __init__(self, users_by_id):
        self.users_by_id = users_by_id
        self._row = None

    def execute(self, sql, *params):
        if "FROM dbo.Users" in sql and params:
            uid = int(params[0])
            user = self.users_by_id.get(uid)
            if user:
                self._row = SimpleNamespace(
                    Id=user["id"],
                    Username=user["username"],
                    PlayerName=user["player_name"],
                    Gems=9999,
                    Gold=9999,
                    Experience=0,
                    Level=1,
                    Wins=0,
                    Losses=0,
                    SelectedCharacterId=user["selected_character_id"],
                    SelectedAvatarId=user.get("selected_avatar_id"),
                )
            else:
                self._row = None
        else:
            self._row = None
        return self

    def fetchone(self):
        return self._row

    def fetchall(self):
        return []


class TestRealtimeWebSocketHubUnit(unittest.TestCase):
    def test_hub_isolates_matchmaking_room_and_duel_subscriptions(self):
        hub = RealtimeWebSocketHub()
        sent_a = []
        sent_b = []

        class _Socket:
            def __init__(self, out):
                self.out = out

            def send(self, text):
                self.out.append(json.loads(text))

        class _DeadSocket:
            def send(self, _text):
                raise RuntimeError("broken pipe")

        c_a = hub.register(_Socket(sent_a), {"id": 1, "player_name": "A"})
        c_b = hub.register(_Socket(sent_b), {"id": 2, "player_name": "B"})
        c_dead = hub.register(_DeadSocket(), {"id": 3, "player_name": "C"})

        hub.subscribe_room(c_a, "123456")
        hub.subscribe_room(c_b, "123456")
        hub.subscribe_room(c_dead, "123456")

        delivered = hub.push_room_snapshots(
            "123456",
            lambda uid: {"code": "123456", "viewer": uid},
        )
        self.assertEqual(delivered, 2)
        self.assertEqual(sent_a[-1], {"type": "room_update", "room": {"code": "123456", "viewer": 1}})
        self.assertEqual(sent_b[-1], {"type": "room_update", "room": {"code": "123456", "viewer": 2}})
        # Socket chết đã được tự động loại bỏ khi gửi thất bại
        self.assertEqual(hub.snapshot_counts()["users"], 2)

        c_a.matchmaking = True
        self.assertEqual(hub.push_user(1, {"type": "matchmaking_matched", "match_id": "m1"}, matchmaking_only=True), 1)
        self.assertEqual(hub.push_user(2, {"type": "matchmaking_matched", "match_id": "m1"}, matchmaking_only=True), 0)

        hub.subscribe_match(c_a, "m-1", since_version=1)
        hub.subscribe_match(c_b, "m-1", since_version=1)
        duel_delivered = hub.push_duel_updates(
            "m-1",
            lambda user, since_ver: {"version": 2, "viewer": user["id"], "since": since_ver, "match": {"version": 2}},
            exclude_user_id=1,
        )
        self.assertEqual(duel_delivered, 1)
        self.assertEqual(sent_b[-1]["match_id"], "m-1")
        self.assertEqual(sent_b[-1]["version"], 2)
        self.assertEqual(c_b.get_match_version("m-1"), 2)
        # Người thực hiện (user 1) đã được loại trừ
        self.assertFalse(any(m.get("type") == "duel_state" for m in sent_a))


@unittest.skipIf(app_mod.sock is None, "flask-sock is not installed")
class TestWebSocketIntegration(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.catalog = app_mod._load_card_catalog()
        deck_cards = app_mod._build_duel_ai_deck(cls.catalog)
        cls.main_cards = [{"card_id": c["id"], "quantity": 1} for c in deck_cards[:40]]
        cls.deck_snapshot = {
            "selected_deck_number": 1,
            "decks": [
                {
                    "number": 1,
                    "name": "Deck 1",
                    "unlocked": True,
                    "duel_error": "",
                    "main_cards": cls.main_cards,
                    "extra_cards": [],
                }
            ],
        }
        cls.users = {
            101: {"id": 101, "username": "u1", "player_name": "Duelist1", "selected_character_id": "kaiba-seto"},
            102: {"id": 102, "username": "u2", "player_name": "Duelist2", "selected_character_id": "muto-yugi"},
        }
        cls.server = make_server("127.0.0.1", 0, app_mod.app, threaded=True)
        cls.port = cls.server.server_port
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        with app_mod._duel_sessions_lock:
            app_mod._duel_sessions.clear()
            app_mod._duel_matches.clear()
        with app_mod._pvp_rooms_lock:
            app_mod._pvp_rooms.clear()
            app_mod._user_room_codes.clear()
        with app_mod._pvp_matchmaking_lock:
            app_mod._pvp_matchmaking_queue.clear()
            app_mod._pvp_matchmaking_results.clear()

        self.patches = [
            patch.object(app_mod, "_ensure_schema", lambda: None),
            patch.object(app_mod.pyodbc, "connect", lambda *a, **k: _FakeConn(self.users)),
            patch.object(app_mod, "_deck_snapshot", lambda *a, **k: self.deck_snapshot),
            patch.object(app_mod, "_ensure_starter_deck_slot", lambda *a, **k: False),
        ]
        for p in self.patches:
            p.start()

    def tearDown(self):
        for p in reversed(self.patches):
            p.stop()

    def _make_session_cookie(self, user_id):
        user = self.users[user_id]
        client = app_mod.app.test_client()
        with client.session_transaction() as sess:
            sess["user_id"] = user["id"]
            sess["username"] = user["username"]
            sess["player_name"] = user["player_name"]
            sess["selected_character_id"] = user["selected_character_id"]
            sess["app_instance_id"] = app_mod._app_instance_id
        resp = client.get("/api/session")
        self.assertEqual(resp.status_code, 200)
        cookie_header = client.get_cookie("session")
        return client, f"session={cookie_header.value}"

    def _recv_type(self, ws, expected_type, timeout=3.0):
        deadline = time.time() + timeout
        while time.time() < deadline:
            raw = ws.receive(timeout=0.5)
            if not raw:
                continue
            msg = json.loads(raw)
            if msg.get("type") == expected_type:
                return msg
        self.fail(f"Did not receive WS message type={expected_type}")

    def _close_ws(self, ws):
        if ws is None:
            return
        try:
            ws.close()
        except ConnectionClosed:
            pass

    def test_unauthenticated_ws_rejected_and_pvp_room_duel_matchmaking_push_realtime(self):
        # 1. Kết nối /ws chưa xác thực nhận payload lỗi 401 gọn gàng
        anon_ws = WsClientConn.connect(f"ws://127.0.0.1:{self.port}/ws")
        try:
            err_msg = json.loads(anon_ws.receive(timeout=2.0))
            self.assertEqual(err_msg.get("type"), "error")
            self.assertEqual(err_msg.get("code"), 401)
        finally:
            self._close_ws(anon_ws)

        c1, cookie1 = self._make_session_cookie(101)
        c2, cookie2 = self._make_session_cookie(102)

        # 2. Tạo phòng + đẩy WS khi User 2 tham gia, đổi chỗ và chủ phòng bắt đầu trận PvP
        r_create = c1.post("/api/arena/rooms")
        self.assertEqual(r_create.status_code, 201)
        room_code = r_create.get_json()["room"]["code"]

        ws1 = WsClientConn.connect(
            f"ws://127.0.0.1:{self.port}/ws?code={room_code}",
            headers={"Cookie": cookie1},
        )
        ws2 = None
        try:
            self._recv_type(ws1, "room_update")
            self._recv_type(ws1, "connected")

            r_join = c2.post("/api/arena/rooms/join", json={"code": room_code})
            self.assertEqual(r_join.status_code, 200)
            push_join = self._recv_type(ws1, "room_update")
            self.assertEqual(push_join["room"]["slots"]["right"]["player_name"], "Duelist2")

            r_start = c1.post(f"/api/arena/rooms/{room_code}/start")
            self.assertEqual(r_start.status_code, 201)
            match_id = r_start.get_json()["match_id"]
            push_start = self._recv_type(ws1, "room_update")
            self.assertEqual(push_start["room"]["status"], "playing")
            self.assertEqual(push_start["room"]["match_id"], match_id)

            # 3. Đăng ký cả hai người chơi vào trận PvP trực tiếp qua WS và kiểm tra đẩy lượt tức thì
            ws2 = WsClientConn.connect(
                f"ws://127.0.0.1:{self.port}/ws?channel=duel&match_id={match_id}&since_version=1",
                headers={"Cookie": cookie2},
            )
            ws1.send(json.dumps({"type": "subscribe_duel", "match_id": match_id, "since_version": 1}))
            self._recv_type(ws2, "connected")

            # Xác định hiện tại đang là lượt của ai
            state1 = c1.get(f"/api/duel/state?match_id={match_id}").get_json()
            viewer1 = state1["match"].get("viewer_side") or "player"
            if state1["match"]["turn_player"] == viewer1:
                actor_client, watcher_ws = c1, ws2
            else:
                actor_client, watcher_ws = c2, ws1

            action_resp = actor_client.post(
                "/api/duel/action",
                json={"match_id": match_id, "action": {"type": "advance_phase"}},
            )
            self.assertEqual(action_resp.status_code, 200, action_resp.get_json())

            duel_push = self._recv_type(watcher_ws, "duel_state")
            self.assertEqual(duel_push["match_id"], match_id)
            self.assertGreaterEqual(duel_push["version"], 2)
            self.assertTrue(len(duel_push.get("pvp_events") or []) >= 1)

            # Đồng bộ mũi tên kéo tạm thời trực tiếp được chuyển tiếp từ người gửi tới đối thủ qua WS
            sender_ws = ws1 if watcher_ws is ws2 else ws2
            sender_ws.send(json.dumps({
                "type": "duel_drag_arrow",
                "match_id": match_id,
                "active": True,
                "source_kind": "mon",
                "source_index": 1,
                "source_instance_id": "atk-1",
                "target_zone_key": "opp-mon-2",
                "direct_target": False,
                "norm_x": 0.45,
                "norm_y": 0.3,
            }))
            arrow_push = self._recv_type(watcher_ws, "duel_drag_arrow")
            self.assertTrue(arrow_push["active"])
            self.assertEqual(arrow_push["source_kind"], "mon")
            self.assertEqual(arrow_push["source_index"], 1)
            self.assertEqual(arrow_push["target_zone_key"], "opp-mon-2")

            sender_ws.send(json.dumps({
                "type": "duel_drag_arrow",
                "match_id": match_id,
                "active": False,
            }))
            arrow_clear = self._recv_type(watcher_ws, "duel_drag_arrow")
            self.assertFalse(arrow_clear["active"])

            abandon_resp = actor_client.post("/api/duel/abandon", json={"match_id": match_id})
            self.assertEqual(abandon_resp.status_code, 200)
            abandon_push = self._recv_type(watcher_ws, "duel_state")
            self.assertTrue(abandon_push["match"]["over"])
            self.assertEqual(abandon_push["match"]["winner"], abandon_push["match"]["viewer_side"])
        finally:
            self._close_ws(ws1)
            self._close_ws(ws2)

        # 4. Đẩy ghép trận qua WS khi User 2 vào hàng chờ sau User 1
        ws_mm = WsClientConn.connect(
            f"ws://127.0.0.1:{self.port}/ws?matchmaking=1",
            headers={"Cookie": cookie1},
        )
        try:
            self._recv_type(ws_mm, "connected")
            mm1 = c1.post("/api/arena/matchmaking/join")
            self.assertEqual(mm1.status_code, 200)
            self.assertEqual(mm1.get_json()["status"], "searching")

            mm2 = c2.post("/api/arena/matchmaking/join")
            self.assertEqual(mm2.status_code, 201)
            mm_match_id = mm2.get_json()["match_id"]

            mm_push = self._recv_type(ws_mm, "matchmaking_matched")
            self.assertEqual(mm_push["match_id"], mm_match_id)
            self.assertEqual(mm_push["opponent"]["player_name"], "Duelist2")
        finally:
            self._close_ws(ws_mm)
