import json
import threading


class WsClient:
    """Represents one active authenticated WebSocket connection."""

    def __init__(self, ws, user):
        self.ws = ws
        self.user_id = int(user["id"])
        self.user = {
            "id": int(user["id"]),
            "username": user.get("username", ""),
            "player_name": user.get("player_name", ""),
            "selected_character_id": user.get("selected_character_id"),
        }
        self.room_code = None
        self.match_id = None
        self.match_versions = {}
        self.matchmaking = False
        self.send_lock = threading.Lock()
        self.closed = False

    def get_match_version(self, match_id):
        with self.send_lock:
            return self.match_versions.get(match_id)

    def set_match_version(self, match_id, version):
        if not match_id or version is None:
            return
        with self.send_lock:
            prev = self.match_versions.get(match_id)
            if prev is None or int(version) > prev:
                self.match_versions[match_id] = int(version)


class RealtimeWebSocketHub:
    """Thread-safe pub/sub registry for PvP duel, room, and matchmaking WebSocket clients."""

    def __init__(self):
        self._lock = threading.RLock()
        self._by_user = {}
        self._by_room = {}
        self._by_match = {}

    def register(self, ws, user):
        client = WsClient(ws, user)
        with self._lock:
            self._by_user.setdefault(client.user_id, set()).add(client)
        return client

    def unregister(self, client):
        if client is None:
            return
        client.closed = True
        with self._lock:
            user_clients = self._by_user.get(client.user_id)
            if user_clients:
                user_clients.discard(client)
                if not user_clients:
                    self._by_user.pop(client.user_id, None)
            if client.room_code:
                room_clients = self._by_room.get(client.room_code)
                if room_clients:
                    room_clients.discard(client)
                    if not room_clients:
                        self._by_room.pop(client.room_code, None)
            if client.match_id:
                match_clients = self._by_match.get(client.match_id)
                if match_clients:
                    match_clients.discard(client)
                    if not match_clients:
                        self._by_match.pop(client.match_id, None)

    def subscribe_room(self, client, room_code):
        code = str(room_code or "").strip() or None
        with self._lock:
            if client.room_code and client.room_code != code:
                old = self._by_room.get(client.room_code)
                if old:
                    old.discard(client)
                    if not old:
                        self._by_room.pop(client.room_code, None)
            client.room_code = code
            if code:
                self._by_room.setdefault(code, set()).add(client)

    def subscribe_match(self, client, match_id, since_version=None):
        mid = str(match_id or "").strip() or None
        with self._lock:
            if client.match_id and client.match_id != mid:
                old = self._by_match.get(client.match_id)
                if old:
                    old.discard(client)
                    if not old:
                        self._by_match.pop(client.match_id, None)
            client.match_id = mid
            if mid:
                self._by_match.setdefault(mid, set()).add(client)
                if since_version is not None:
                    client.set_match_version(mid, since_version)

    def send_json(self, client, payload):
        if client is None or client.closed:
            return False
        try:
            encoded = json.dumps(payload, ensure_ascii=False)
        except (TypeError, ValueError):
            return False
        try:
            with client.send_lock:
                if client.closed:
                    return False
                client.ws.send(encoded)
            return True
        except Exception:
            self.unregister(client)
            return False

    def push_user(self, user_id, payload, matchmaking_only=False):
        with self._lock:
            clients = list(self._by_user.get(int(user_id), ()))
        delivered = 0
        for client in clients:
            if matchmaking_only and not client.matchmaking:
                continue
            if self.send_json(client, payload):
                delivered += 1
        return delivered

    def push_room_snapshots(self, room_code, build_for_user):
        code = str(room_code or "").strip()
        if not code:
            return 0
        with self._lock:
            clients = list(self._by_room.get(code, ()))
        if not clients:
            return 0
        cache = {}
        delivered = 0
        for client in clients:
            uid = client.user_id
            if uid not in cache:
                cache[uid] = build_for_user(uid)
            room_payload = cache[uid]
            if room_payload is None:
                continue
            if self.send_json(client, {"type": "room_update", "room": room_payload}):
                delivered += 1
        return delivered

    def push_duel_updates(self, match_id, build_payload_for_viewer, exclude_user_id=None):
        mid = str(match_id or "").strip()
        if not mid:
            return 0
        with self._lock:
            clients = list(self._by_match.get(mid, ()))
        if not clients:
            return 0
        delivered = 0
        for client in clients:
            if exclude_user_id is not None and client.user_id == int(exclude_user_id):
                continue
            since_ver = client.get_match_version(mid)
            payload = build_payload_for_viewer(client.user, since_ver)
            if not payload or payload.get("unchanged"):
                continue
            if self.send_json(client, {"type": "duel_state", "match_id": mid, **payload}):
                client.set_match_version(mid, payload.get("version"))
                delivered += 1
        return delivered

    def push_duel_ephemeral(self, match_id, payload, exclude_user_id=None):
        mid = str(match_id or "").strip()
        if not mid:
            return 0
        with self._lock:
            clients = list(self._by_match.get(mid, ()))
        if not clients:
            return 0
        delivered = 0
        for client in clients:
            if exclude_user_id is not None and client.user_id == int(exclude_user_id):
                continue
            if self.send_json(client, payload):
                delivered += 1
        return delivered

    def snapshot_counts(self):
        with self._lock:
            return {
                "users": len(self._by_user),
                "rooms": len(self._by_room),
                "matches": len(self._by_match),
            }
