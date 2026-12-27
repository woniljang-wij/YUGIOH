import calendar
from copy import deepcopy
import logging
import json
import os
import random
import re
import secrets
import threading
import time
import uuid
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
import unicodedata
from urllib.parse import unquote

import pyodbc
from dotenv import load_dotenv
from flask import Flask, Response, jsonify, redirect, request, send_from_directory, session, stream_with_context, url_for
from werkzeug.security import check_password_hash, generate_password_hash

try:
    from flask_sock import Sock
except ImportError:  # pragma: no cover - optional in environments without flask-sock
    Sock = None

from ws_hub import RealtimeWebSocketHub

from duel.duel_actions import DuelActionEngine, MAX_HAND_SIZE
from duel.duel_ai import filter_chain_response_options_for_player
from duel.duel_effects import build_effect_registry, complete_pending_discard
from duel.duel_engine import (
    DuelEffectEngine,
    DuelRuleError,
    _card_instance,
    create_duel_state,
    current_stats,
    find_card,
    is_equipped_with_nibelungs_ring,
    opponent_of,
)


BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_DIR = BACKEND_DIR.parent
FRONTEND_DIR = PROJECT_DIR / "frontend"
REACT_BUILD_DIR = FRONTEND_DIR / "react-build"
load_dotenv(BACKEND_DIR / ".env")

DATABASE_NAME = "YUGIOHDB"
USERNAME_PATTERN = re.compile(r"^[A-Za-z0-9_.-]{3,24}$")
EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
CHARACTER_IDS = {"kaiba-seto", "muto-yugi", "jonouchi-katsuya"}
STARTER_CHARACTER_IDS = ("kaiba-seto", "muto-yugi", "jonouchi-katsuya")
LEVEL_THRESHOLDS = {
    1: 0,
    2: 100,
    3: 300,
    4: 600,
    5: 1000,
    6: 1500,
    7: 2100,
    8: 2800,
    9: 3600,
    10: 4500,
}
MAX_LEVEL = max(LEVEL_THRESHOLDS)
EXP_PER_ITEM = 10
INVENTORY_ITEMS = {
    "character_card": {
        "name": "Thẻ bài nhân vật",
        "description": "Dùng để mua bài trong tiệm bài.",
        "image": "assets/images/items/character-card.webp",
        "usable": False,
    },
    "rename_card": {
        "name": "Thẻ Đổi Tên",
        "description": "Dùng để thay đổi tên tài khoản người chơi.",
        "image": "assets/images/items/rename-card.webp",
        "usable": False,
    },
    "r_fragment": {
        "name": "Mảnh R",
        "description": "Dùng để ghép thành Mảnh SR.",
        "image": "assets/images/items/r-fragment.webp",
        "usable": False,
    },
    "sr_fragment": {
        "name": "Mảnh SR",
        "description": "Dùng để ghép thành Mảnh UR.",
        "image": "assets/images/items/sr-fragment.webp",
        "usable": False,
    },
    "ur_fragment": {
        "name": "Mảnh UR",
        "description": "Dùng để ghép thành Mảnh GR.",
        "image": "assets/images/items/ur-fragment.webp",
        "usable": False,
    },
    "gr_fragment": {
        "name": "Mảnh GR",
        "description": "Mảnh cấp cao nhất, không thể ghép tiếp.",
        "image": "assets/images/items/gr-fragment.webp",
        "usable": False,
    },
    "exp": {
        "name": "EXP",
        "description": "Dùng để tăng kinh nghiệm cho tài khoản người chơi.",
        "image": "assets/images/items/exp.webp",
        "usable": True,
    },
    "avatar_chibi_yugi_1": {
        "name": "Vua Trò Chơi Tí Hon",
        "description": "Ảnh đại diện Muto Yugi phiên bản Chibi Tinh Nghịch.",
        "image": "assets/images/avatar/chibiyugi1.webp",
        "usable": False,
        "avatar_price": 5000,
    },
    "avatar_chibi_kaiba_1": {
        "name": "Bá Chủ Rồng Trắng",
        "description": "Ảnh đại diện Kaiba Seto phiên bản Chibi Kiêu Hãnh.",
        "image": "assets/images/avatar/chibikaiba1.webp",
        "usable": False,
        "avatar_price": 5000,
    },
    "avatar_chibi_jonouchi_1": {
        "name": "Chiến Binh Rực Lửa",
        "description": "Ảnh đại diện Jonouchi Katsuya phiên bản Chibi Nhiệt Huyết.",
        "image": "assets/images/avatar/chibijonouchi.webp",
        "usable": False,
        "avatar_price": 5000,
    },
    "avatar_chibi_yugi_2": {
        "name": "Pharaoh Ngàn Năm",
        "description": "Ảnh đại diện Muto Yugi phiên bản Chibi Huyền Thoại.",
        "image": "assets/images/avatar/chibiyugi2.webp",
        "usable": False,
        "avatar_price": 8000,
    },
    "avatar_chibi_kaiba_2": {
        "name": "Đế Vương Bạch Long",
        "description": "Ảnh đại diện Kaiba Seto phiên bản Chibi Bá Đạo.",
        "image": "assets/images/avatar/chibikaiba2.webp",
        "usable": False,
        "avatar_price": 8000,
    },
    "avatar_chibi_jonouchi_2": {
        "name": "Hiệp Sĩ Rồng Đỏ",
        "description": "Ảnh đại diện Jonouchi Katsuya phiên bản Chibi Bất Bại.",
        "image": "assets/images/avatar/chibijonouchi2.webp",
        "usable": False,
        "avatar_price": 8000,
    },
    "avatar_kuriboh_1": {
        "name": "Kuriboh Tinh Nghịch",
        "description": "Ảnh đại diện Kuriboh phiên bản Chibi Tinh Nghịch.",
        "image": "assets/images/avatar/chibikuriboh.webp",
        "usable": False,
        "avatar_price": 5000,
    },
}
AVATAR_ITEM_IDS = (
    "avatar_chibi_yugi_1",
    "avatar_chibi_kaiba_1",
    "avatar_chibi_jonouchi_1",
    "avatar_chibi_yugi_2",
    "avatar_chibi_kaiba_2",
    "avatar_chibi_jonouchi_2",
    "avatar_kuriboh_1",
)
FRAGMENT_MERGE_RECIPES = {
    "r_fragment": {"quantity": 40, "gold": 1000, "reward_item": "sr_fragment"},
    "sr_fragment": {"quantity": 20, "gold": 2000, "reward_item": "ur_fragment"},
    "ur_fragment": {"quantity": 10, "gold": 3000, "reward_item": "gr_fragment"},
}
CARD_DISMANTLE_QUANTITY = 3
CARD_RARITY_FRAGMENT_ITEMS = {
    "R": "r_fragment",
    "RARE": "r_fragment",
    "SR": "sr_fragment",
    "SUPER RARE": "sr_fragment",
    "UR": "ur_fragment",
    "ULTRA RARE": "ur_fragment",
    "GR": "gr_fragment",
    "GOLD RARE": "gr_fragment",
}
INVENTORY_SOURCE_LABELS = {
    "character_card": "Điểm danh",
    "exp": "Điểm danh",
    "rename_card": "Shop Vật Phẩm",
}
CARD_DATA_PATH = BACKEND_DIR / "data" / "cards.json"
ASSETS_DIR = BACKEND_DIR / "assets"
GOD_PACK_ID = "god"
GOD_CARD_FRAGMENT_ITEM_ID = "ur_fragment"
GOD_CARD_GR_FRAGMENT_ITEM_ID = "gr_fragment"
GOD_CARD_FRAGMENT_COST = 5
SHOP_PACKS = {
    "kaiba": {
        "character_id": "kaiba",
        "unlock_character_id": "kaiba-seto",
        "owner": "SETO KAIBA",
        "name": "Gói Bài Rồng",
        "description": "Sức mạnh của rồng trắng mắt xanh",
    },
    "yugi": {
        "character_id": "yugi",
        "unlock_character_id": "muto-yugi",
        "owner": "YAMI YUGI",
        "name": "Gói Bài Phù Thủy",
        "description": "Đánh thức sức mạnh ngàn năm",
    },
    "jonouchi": {
        "character_id": "jonouchi",
        "unlock_character_id": "jonouchi-katsuya",
        "owner": "JONOUCHI KATSUYA",
        "name": "Gói Bài Chiến Binh",
        "description": "Những lá bài gắn với Jonouchi Katsuya",
    },
    GOD_PACK_ID: {
        "character_id": None,
        "unlock_character_id": None,
        "card_pack_id": GOD_PACK_ID,
        "purchase_mode": "single_card",
        "prices_by_card_id": {
            "s-the-seal-of-orichalcos": {
                "item_id": GOD_CARD_FRAGMENT_ITEM_ID,
                "quantity": 3,
            },
        },
        "prices_by_rarity": {
            "UR": {
                "item_id": GOD_CARD_FRAGMENT_ITEM_ID,
                "quantity": GOD_CARD_FRAGMENT_COST,
            },
            "GR": {
                "item_id": GOD_CARD_GR_FRAGMENT_ITEM_ID,
                "quantity": GOD_CARD_FRAGMENT_COST,
            },
        },
        "price_item_id": GOD_CARD_FRAGMENT_ITEM_ID,
        "price_per_card": GOD_CARD_FRAGMENT_COST,
        "resettable": False,
        "owner": "GÓI BÀI HƯ VÔ",
        "name": "Gói Bài Thần",
        "description": "Các lá bài thần thoại, mỗi lá chỉ được sở hữu một bản.",
    },
}
PACK_COUNTS = (1, 10, 50)
PACK_RARITY_WEIGHTS = {"R": 70, "SR": 20, "UR": 10}
GOLD_PACK_PRICE = 500
GEM_PACK_PRICE = 700
DECK_COUNT = 10
DUEL_MAIN_MIN = 40
DECK_MAIN_LIMIT = 60
DECK_EXTRA_LIMIT = 20
DECK_UNLOCK_PRICES = {deck_number: 1000 for deck_number in range(2, DECK_COUNT + 1)}
GEM_EXCHANGE_OPTIONS = {
    100: 1000,
    1000: 10000,
    6000: 60000,
}
RENAME_CARD_GEM_PRICE = 500
MAX_RENAME_CARD_PURCHASE = 2147483
BUSINESS_TIMEZONE = timezone(timedelta(hours=7), name="Asia/Ho_Chi_Minh")
ONLINE_HEARTBEAT_MAX_GAP_SECONDS = 90
ATTENDANCE_REWARDS = {
    "gold": {"name": "Vàng", "image": "assets/images/currency/gold.webp"},
    "gems": {"name": "Gem", "image": "assets/images/currency/gem.webp"},
    "character_card": {
        "name": "Thẻ bài nhân vật",
        "image": "assets/images/items/character-card.webp",
    },
    "rename_card": {
        "name": INVENTORY_ITEMS["rename_card"]["name"],
        "image": INVENTORY_ITEMS["rename_card"]["image"],
    },
    "exp": {"name": "EXP", "image": "assets/images/items/exp.webp"},
}
MONTHLY_ATTENDANCE_CYCLE = (
    ("gold", 2000),
    ("gems", 100),
    ("character_card", 5),
    ("exp", 10),
)
ONLINE_ATTENDANCE_MILESTONES = (
    {"minutes": 5, "rewards": (("gold", 400),)},
    {"minutes": 10, "rewards": (("gold", 600),)},
    {"minutes": 20, "rewards": (("gold", 800),)},
    {"minutes": 30, "rewards": (("gold", 1000),)},
    {
        "minutes": 60,
        "rewards": (
            ("gold", 2000),
            ("gems", 500),
            ("character_card", 10),
            ("exp", 20),
        ),
    },
)
MISSION_REWARDS = {
    "daily_login": {
        "name": "Đăng nhập hằng ngày",
        "description": "Đăng nhập vào game.",
        "target": 1,
        "cycle": "daily",
        "rewards": (("gold", 200), ("activity_points", 10)),
    },
    "daily_attendance": {
        "name": "Điểm danh",
        "description": "Thực hiện điểm danh 1 lần.",
        "target": 1,
        "cycle": "daily",
        "rewards": (("gold", 500), ("activity_points", 20)),
    },
    "daily_pack": {
        "name": "Mua gói bài",
        "description": "Mua thành công ít nhất 1 gói bài.",
        "target": 1,
        "cycle": "daily",
        "rewards": (("character_card", 5), ("activity_points", 30)),
    },
    "daily_ai_duel": {
        "name": "Đấu với máy",
        "description": "Hoàn thành 1 trận đấu với máy.",
        "target": 1,
        "cycle": "daily",
        "rewards": (("gold", 3000), ("activity_points", 50)),
    },
    "weekly_attendance": {
        "name": "Điểm danh tuần",
        "description": "Điểm danh 5 lần trong tuần.",
        "target": 5,
        "cycle": "weekly",
        "rewards": (("gems", 500), ("activity_points", 60)),
    },
}
QUEST_REWARD_DEFINITIONS = {
    "gold": {"name": "Vàng", "image": ATTENDANCE_REWARDS["gold"]["image"]},
    "gems": {"name": "Gem", "image": ATTENDANCE_REWARDS["gems"]["image"]},
    "character_card": {
        "name": INVENTORY_ITEMS["character_card"]["name"],
        "image": INVENTORY_ITEMS["character_card"]["image"],
    },
    "exp": {
        "name": INVENTORY_ITEMS["exp"]["name"],
        "image": INVENTORY_ITEMS["exp"]["image"],
    },
    "rename_card": {
        "name": INVENTORY_ITEMS["rename_card"]["name"],
        "image": INVENTORY_ITEMS["rename_card"]["image"],
    },
    "activity_points": {
        "name": "Điểm năng động",
        "image": "assets/images/progression/activity-points.webp",
    },
}
ACTIVITY_CHESTS = (
    {"id": "chest_50", "threshold": 50, "rewards": (("gold", 200),)},
    {"id": "chest_100", "threshold": 100, "rewards": (("gold", 500),)},
    {"id": "chest_200", "threshold": 200, "rewards": (("gold", 1000), ("gems", 10))},
    {
        "id": "chest_300",
        "threshold": 300,
        "rewards": (("character_card", 5), ("exp", 5)),
    },
    {"id": "chest_500", "threshold": 500, "rewards": (("gems", 1000),)},
)

app = Flask(__name__, static_folder=None)
app.secret_key = os.environ.get("FLASK_SECRET_KEY")
app.config.update(
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=os.environ.get("SESSION_COOKIE_SECURE", "false").lower() == "true",
)
app.logger.setLevel(logging.INFO)

HTML_PAGE_PATHS = {
    "/",
    "/login",
    "/login.html",
    "/react.html",
    "/start",
    "/start.html",
    "/react-start.html",
    "/index.html",
    "/duel.html",
}


def _business_datetime(now_utc=None):
    now_utc = now_utc or datetime.now(timezone.utc)
    if now_utc.tzinfo is None:
        now_utc = now_utc.replace(tzinfo=timezone.utc)
    return now_utc.astimezone(BUSINESS_TIMEZONE)


def _attendance_reward(kind, amount):
    definition = ATTENDANCE_REWARDS[kind]
    return {
        "kind": kind,
        "name": definition["name"],
        "amount": amount,
        "image": definition["image"],
    }


def _monthly_attendance_reward(day):
    if not isinstance(day, int) or isinstance(day, bool) or day < 1:
        raise ValueError("Ngày điểm danh không hợp lệ.")
    kind, amount = MONTHLY_ATTENDANCE_CYCLE[(day - 1) % len(MONTHLY_ATTENDANCE_CYCLE)]
    return _attendance_reward(kind, amount)


def _rename_card_cost(successful_rename_count):
    return min(max(0, int(successful_rename_count)), 10)


def _rename_card_purchase_price(quantity):
    if (
        not isinstance(quantity, int)
        or isinstance(quantity, bool)
        or quantity < 1
        or quantity > MAX_RENAME_CARD_PURCHASE
    ):
        raise ValueError("Số lượng Thẻ Đổi Tên cần mua không hợp lệ.")
    return quantity * RENAME_CARD_GEM_PRICE


def _validated_player_name(value):
    if not isinstance(value, str):
        raise ValueError("Vui lòng nhập tên người chơi hợp lệ.")
    player_name = value.strip()
    if not player_name:
        raise ValueError("Tên người chơi không được để trống.")
    if len(player_name.encode("utf-16-le")) // 2 > 24:
        raise ValueError("Tên người chơi cần có từ 1 đến 24 ký tự.")
    allowed_categories = {"L", "M", "N"}
    if not all(
        character in " ._-"
        or unicodedata.category(character)[0] in allowed_categories
        for character in player_name
    ) or not any(
        unicodedata.category(character)[0] in {"L", "N"}
        for character in player_name
    ):
        raise ValueError("Tên chỉ được chứa chữ cái, chữ số, dấu cách, dấu chấm, gạch dưới hoặc gạch ngang.")
    return player_name


def _makeup_attendance_cost(successful_makeups):
    return min(100 + 50 * successful_makeups, 1000)


def _split_online_seconds(start_utc, end_utc):
    if start_utc.tzinfo is None:
        start_utc = start_utc.replace(tzinfo=timezone.utc)
    if end_utc.tzinfo is None:
        end_utc = end_utc.replace(tzinfo=timezone.utc)
    if end_utc <= start_utc:
        return {}

    daily_seconds = {}
    cursor = start_utc
    while cursor < end_utc:
        business_day = cursor.astimezone(BUSINESS_TIMEZONE).date()
        next_midnight = datetime.combine(
            business_day + timedelta(days=1),
            datetime.min.time(),
            BUSINESS_TIMEZONE,
        ).astimezone(timezone.utc)
        segment_end = min(end_utc, next_midnight)
        seconds = int((segment_end - cursor).total_seconds())
        if seconds > 0:
            daily_seconds[business_day] = daily_seconds.get(business_day, 0) + seconds
        cursor = segment_end
    return daily_seconds


def _online_attendance_milestones(claimed_keys=()):
    claimed_keys = set(claimed_keys)
    return [
        {
            "minutes": milestone["minutes"],
            "required_seconds": milestone["minutes"] * 60,
            "rewards": [
                _attendance_reward(kind, amount)
                for kind, amount in milestone["rewards"]
            ],
            "claimed": str(milestone["minutes"]) in claimed_keys,
        }
        for milestone in ONLINE_ATTENDANCE_MILESTONES
    ]


@app.after_request
def prevent_html_page_caching(response):
    if request.path in HTML_PAGE_PATHS:
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"
    elif request.path.startswith("/assets/images/") and response.status_code == 200:
        response.headers["Cache-Control"] = "public, max-age=604800"
    return response


_schema_ready = False
_schema_lock = threading.Lock()
_app_instance_id = secrets.token_urlsafe(32)
_duel_sessions = {}
_duel_matches = {}
_duel_sessions_lock = threading.RLock()
PVP_TURN_LIMIT_SECONDS = 90
_pvp_timer_watchdog_started = False
_pvp_timer_watchdog_lock = threading.Lock()
_pvp_rooms = {}
_user_room_codes = {}
_pvp_rooms_lock = threading.RLock()
_pvp_matchmaking_queue = []
_pvp_matchmaking_results = {}
_pvp_matchmaking_lock = threading.RLock()
_ws_hub = RealtimeWebSocketHub()
sock = Sock(app) if Sock is not None else None
_duel_action_engine = DuelActionEngine(
    DuelEffectEngine(build_effect_registry())
)


class AuthConfigurationError(Exception):
    pass


class ActionRequestConflict(Exception):
    pass


class ShopPackStockExhausted(Exception):
    pass


def _required_setting(name):
    value = os.environ.get(name, "").strip()
    if not value:
        raise AuthConfigurationError(f"{name} chưa được cấu hình trong backend/.env.")
    return value


def _odbc_value(value):
    return "{" + value.replace("}", "}}") + "}"


def _connection_string(database):
    driver = os.environ.get("SQL_DRIVER", "ODBC Driver 18 for SQL Server").strip()
    server = os.environ.get("SQL_SERVER", r".\SQLEXPRESS").strip()
    encrypt = os.environ.get("SQL_ENCRYPT", "no").strip()
    parts = [
        f"DRIVER={_odbc_value(driver)};"
        f"SERVER={_odbc_value(server)};",
        f"DATABASE={_odbc_value(database)};",
        f"Encrypt={encrypt};",
        "TrustServerCertificate=yes;",
    ]
    auth_mode = os.environ.get("SQL_AUTH_MODE", "windows").strip().lower()
    if auth_mode == "windows":
        parts.append("Trusted_Connection=yes;")
    elif auth_mode == "sql":
        parts.extend(
            [
                f"UID={_odbc_value(_required_setting('SQL_USERNAME'))};",
                f"PWD={_odbc_value(_required_setting('SQL_PASSWORD'))};",
            ]
        )
    else:
        raise AuthConfigurationError("SQL_AUTH_MODE chỉ nhận giá trị 'windows' hoặc 'sql'.")
    return "".join(parts)


def _ensure_schema():
    global _schema_ready
    if _schema_ready:
        return

    with _schema_lock:
        if _schema_ready:
            return

        _required_setting("FLASK_SECRET_KEY")
        with pyodbc.connect(
            _connection_string("master"),
            timeout=5,
            autocommit=True,
        ) as master_connection:
            master_connection.cursor().execute(
                "IF DB_ID(N'YUGIOHDB') IS NULL CREATE DATABASE [YUGIOHDB]"
            )
            master_connection.cursor().execute("ALTER DATABASE [YUGIOHDB] SET AUTO_CLOSE OFF")

        with pyodbc.connect(
            _connection_string(DATABASE_NAME),
            timeout=5,
            autocommit=True,
        ) as connection:
            cursor = connection.cursor()
            cursor.execute(
                """
                IF OBJECT_ID(N'dbo.Users', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.Users (
                        Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
                        Username NVARCHAR(24) NOT NULL,
                        PlayerName NVARCHAR(24) NOT NULL,
                        Email NVARCHAR(254) NOT NULL,
                        PasswordHash NVARCHAR(255) NOT NULL,
                        CreatedAt DATETIME2 NOT NULL
                            CONSTRAINT DF_Users_CreatedAt DEFAULT SYSUTCDATETIME()
                    )
                END
                """
            )
            cursor.execute(
                """
                IF COL_LENGTH(N'dbo.Users', N'PlayerName') IS NULL
                    ALTER TABLE dbo.Users ADD PlayerName NVARCHAR(24) NULL;
                """
            )
            cursor.execute(
                """
                UPDATE dbo.Users
                SET PlayerName = Username
                WHERE PlayerName IS NULL OR LTRIM(RTRIM(PlayerName)) = N'';
                """
            )
            cursor.execute(
                """
                ALTER TABLE dbo.Users ALTER COLUMN PlayerName NVARCHAR(24) NOT NULL;
                """
            )
            cursor.execute(
                """
                IF COL_LENGTH(N'dbo.Users', N'SuccessfulRenameCount') IS NULL
                    ALTER TABLE dbo.Users ADD SuccessfulRenameCount INT NOT NULL
                        CONSTRAINT DF_Users_SuccessfulRenameCount DEFAULT (0) WITH VALUES;
                """
            )
            cursor.execute(
                """
                IF COL_LENGTH(N'dbo.Users', N'SelectedCharacterId') IS NULL
                    ALTER TABLE dbo.Users ADD SelectedCharacterId NVARCHAR(32) NOT NULL
                        CONSTRAINT DF_Users_SelectedCharacterId
                        DEFAULT (N'jonouchi-katsuya') WITH VALUES;
                IF COL_LENGTH(N'dbo.Users', N'SelectedAvatarId') IS NULL
                    ALTER TABLE dbo.Users ADD SelectedAvatarId NVARCHAR(64) NULL;

                DECLARE @selectedCharacterDefault sysname;
                SELECT @selectedCharacterDefault = dc.name
                FROM sys.default_constraints dc
                INNER JOIN sys.columns c
                    ON c.object_id = dc.parent_object_id
                    AND c.column_id = dc.parent_column_id
                WHERE dc.parent_object_id = OBJECT_ID(N'dbo.Users')
                    AND c.name = N'SelectedCharacterId';
                IF @selectedCharacterDefault IS NOT NULL
                BEGIN
                    DECLARE @dropSelectedCharacterDefault nvarchar(max);
                    SET @dropSelectedCharacterDefault =
                        N'ALTER TABLE dbo.Users DROP CONSTRAINT '
                        + QUOTENAME(@selectedCharacterDefault);
                    EXEC sp_executesql @dropSelectedCharacterDefault;
                END;
                ALTER TABLE dbo.Users ALTER COLUMN SelectedCharacterId NVARCHAR(32) NULL;
                """
            )
            cursor.execute(
                """
                IF COL_LENGTH(N'dbo.Users', N'Gold') IS NULL
                    ALTER TABLE dbo.Users ADD Gold BIGINT NOT NULL
                        CONSTRAINT DF_Users_Gold DEFAULT (0) WITH VALUES;
                IF COL_LENGTH(N'dbo.Users', N'Gems') IS NULL
                    ALTER TABLE dbo.Users ADD Gems INT NOT NULL
                        CONSTRAINT DF_Users_Gems DEFAULT (0) WITH VALUES;
                IF EXISTS (
                    SELECT 1 FROM sys.default_constraints
                    WHERE name = N'DF_Users_Gold' AND parent_object_id = OBJECT_ID(N'dbo.Users')
                      AND definition <> N'((0))'
                )
                BEGIN
                    ALTER TABLE dbo.Users DROP CONSTRAINT DF_Users_Gold;
                    ALTER TABLE dbo.Users ADD CONSTRAINT DF_Users_Gold DEFAULT (0) FOR Gold;
                END;
                IF EXISTS (
                    SELECT 1 FROM sys.default_constraints
                    WHERE name = N'DF_Users_Gems' AND parent_object_id = OBJECT_ID(N'dbo.Users')
                      AND definition <> N'((0))'
                )
                BEGIN
                    ALTER TABLE dbo.Users DROP CONSTRAINT DF_Users_Gems;
                    ALTER TABLE dbo.Users ADD CONSTRAINT DF_Users_Gems DEFAULT (0) FOR Gems;
                END;
                IF COL_LENGTH(N'dbo.Users', N'Experience') IS NULL
                    ALTER TABLE dbo.Users ADD Experience BIGINT NOT NULL
                        CONSTRAINT DF_Users_Experience DEFAULT (0) WITH VALUES;
                IF COL_LENGTH(N'dbo.Users', N'Level') IS NULL
                    ALTER TABLE dbo.Users ADD Level INT NOT NULL
                        CONSTRAINT DF_Users_Level DEFAULT (1) WITH VALUES;
                """
            )

            cursor.execute(
                """
                IF NOT EXISTS (
                    SELECT 1 FROM sys.indexes
                    WHERE name = N'UX_Users_Username' AND object_id = OBJECT_ID(N'dbo.Users')
                )
                    CREATE UNIQUE INDEX UX_Users_Username ON dbo.Users(Username)
                """
            )
            cursor.execute(
                """
                IF NOT EXISTS (
                    SELECT 1 FROM sys.indexes
                    WHERE name = N'UX_Users_Email' AND object_id = OBJECT_ID(N'dbo.Users')
                )
                    CREATE UNIQUE INDEX UX_Users_Email ON dbo.Users(Email)
                """
            )
            cursor.execute(
                """
                IF OBJECT_ID(N'dbo.PlayerCards', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.PlayerCards (
                        UserId INT NOT NULL,
                        CardId NVARCHAR(64) NOT NULL,
                        Quantity INT NOT NULL,
                        CONSTRAINT PK_PlayerCards PRIMARY KEY (UserId, CardId),
                        CONSTRAINT FK_PlayerCards_Users FOREIGN KEY (UserId)
                            REFERENCES dbo.Users(Id) ON DELETE CASCADE,
                        CONSTRAINT CK_PlayerCards_Quantity CHECK (Quantity > 0)
                    )
                END
                """
            )
            cursor.execute(
                """
                IF OBJECT_ID(N'dbo.PlayerDecks', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.PlayerDecks (
                        UserId INT NOT NULL,
                        DeckNumber TINYINT NOT NULL,
                        Name NVARCHAR(32) NOT NULL,
                        Notes NVARCHAR(240) NOT NULL
                            CONSTRAINT DF_PlayerDecks_Notes DEFAULT (N''),
                        IsUnlocked BIT NOT NULL
                            CONSTRAINT DF_PlayerDecks_IsUnlocked DEFAULT (0),
                        Version INT NOT NULL
                            CONSTRAINT DF_PlayerDecks_Version DEFAULT (1),
                        CreatedAtUtc DATETIME2 NOT NULL
                            CONSTRAINT DF_PlayerDecks_CreatedAtUtc DEFAULT SYSUTCDATETIME(),
                        UpdatedAtUtc DATETIME2 NOT NULL
                            CONSTRAINT DF_PlayerDecks_UpdatedAtUtc DEFAULT SYSUTCDATETIME(),
                        CONSTRAINT PK_PlayerDecks PRIMARY KEY (UserId, DeckNumber),
                        CONSTRAINT FK_PlayerDecks_Users FOREIGN KEY (UserId)
                            REFERENCES dbo.Users(Id) ON DELETE CASCADE,
                        CONSTRAINT CK_PlayerDecks_Number CHECK (DeckNumber BETWEEN 1 AND 10),
                        CONSTRAINT CK_PlayerDecks_Version CHECK (Version > 0)
                    )
                END
                IF OBJECT_ID(N'dbo.PlayerDeckCards', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.PlayerDeckCards (
                        UserId INT NOT NULL,
                        DeckNumber TINYINT NOT NULL,
                        Location NVARCHAR(8) NOT NULL,
                        CardId NVARCHAR(64) NOT NULL,
                        Quantity INT NOT NULL,
                        SortOrder INT NOT NULL,
                        CONSTRAINT PK_PlayerDeckCards
                            PRIMARY KEY (UserId, DeckNumber, Location, CardId),
                        CONSTRAINT FK_PlayerDeckCards_Decks
                            FOREIGN KEY (UserId, DeckNumber)
                            REFERENCES dbo.PlayerDecks(UserId, DeckNumber) ON DELETE CASCADE,
                        CONSTRAINT CK_PlayerDeckCards_Location
                            CHECK (Location IN (N'main', N'extra')),
                        CONSTRAINT CK_PlayerDeckCards_Quantity CHECK (Quantity BETWEEN 1 AND 3),
                        CONSTRAINT CK_PlayerDeckCards_SortOrder CHECK (SortOrder >= 0)
                    )
                END
                IF OBJECT_ID(N'dbo.PlayerDuelPreferences', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.PlayerDuelPreferences (
                        UserId INT NOT NULL,
                        SelectedDeckNumber TINYINT NOT NULL,
                        UpdatedAtUtc DATETIME2 NOT NULL
                            CONSTRAINT DF_PlayerDuelPreferences_UpdatedAtUtc DEFAULT SYSUTCDATETIME(),
                        CONSTRAINT PK_PlayerDuelPreferences PRIMARY KEY (UserId),
                        CONSTRAINT FK_PlayerDuelPreferences_Decks
                            FOREIGN KEY (UserId, SelectedDeckNumber)
                            REFERENCES dbo.PlayerDecks(UserId, DeckNumber) ON DELETE CASCADE,
                        CONSTRAINT CK_PlayerDuelPreferences_Deck
                            CHECK (SelectedDeckNumber BETWEEN 1 AND 10)
                    )
                END
                IF OBJECT_ID(N'dbo.PlayerNewCards', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.PlayerNewCards (
                        UserId INT NOT NULL,
                        CardId NVARCHAR(64) NOT NULL,
                        IsViewed BIT NOT NULL
                            CONSTRAINT DF_PlayerNewCards_IsViewed DEFAULT (0),
                        CreatedAtUtc DATETIME2 NOT NULL
                            CONSTRAINT DF_PlayerNewCards_CreatedAtUtc DEFAULT SYSUTCDATETIME(),
                        ViewedAtUtc DATETIME2 NULL,
                        CONSTRAINT PK_PlayerNewCards PRIMARY KEY (UserId, CardId),
                        CONSTRAINT FK_PlayerNewCards_Users FOREIGN KEY (UserId)
                            REFERENCES dbo.Users(Id) ON DELETE CASCADE
                    )
                END
                INSERT INTO dbo.PlayerDecks (UserId, DeckNumber, Name, IsUnlocked)
                SELECT users.Id, 1, N'Bộ Bài 1', 1
                FROM dbo.Users users
                WHERE NOT EXISTS (
                    SELECT 1 FROM dbo.PlayerDecks decks
                    WHERE decks.UserId = users.Id AND decks.DeckNumber = 1
                )
                """
            )
            cursor.execute(
                """
                IF OBJECT_ID(N'dbo.PlayerCharacters', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.PlayerCharacters (
                        UserId INT NOT NULL,
                        CharacterId NVARCHAR(32) NOT NULL,
                        UnlockedAtLevel INT NOT NULL,
                        CONSTRAINT PK_PlayerCharacters PRIMARY KEY (UserId, CharacterId),
                        CONSTRAINT FK_PlayerCharacters_Users FOREIGN KEY (UserId)
                            REFERENCES dbo.Users(Id) ON DELETE CASCADE
                    )
                END
                """
            )
            cursor.execute(
                """
                IF OBJECT_ID(N'dbo.PlayerInventory', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.PlayerInventory (
                        UserId INT NOT NULL,
                        ItemId NVARCHAR(32) NOT NULL,
                        Quantity INT NOT NULL,
                        CONSTRAINT PK_PlayerInventory PRIMARY KEY (UserId, ItemId),
                        CONSTRAINT FK_PlayerInventory_Users FOREIGN KEY (UserId)
                            REFERENCES dbo.Users(Id) ON DELETE CASCADE,
                        CONSTRAINT CK_PlayerInventory_Quantity CHECK (Quantity > 0)
                    )
                END
                """
            )
            cursor.execute(
                """
                IF OBJECT_ID(N'dbo.PlayerItemEvents', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.PlayerItemEvents (
                        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
                        UserId INT NOT NULL,
                        ItemId NVARCHAR(32) NOT NULL,
                        Quantity INT NOT NULL,
                        Source NVARCHAR(80) NOT NULL,
                        RequestId NVARCHAR(36) NULL,
                        CreatedAt DATETIME2 NOT NULL
                            CONSTRAINT DF_PlayerItemEvents_CreatedAt DEFAULT SYSUTCDATETIME(),
                        CONSTRAINT FK_PlayerItemEvents_Users FOREIGN KEY (UserId)
                            REFERENCES dbo.Users(Id) ON DELETE CASCADE
                    )
                END
                IF NOT EXISTS (
                    SELECT 1 FROM sys.indexes
                    WHERE name = N'UX_PlayerItemEvents_Request'
                        AND object_id = OBJECT_ID(N'dbo.PlayerItemEvents')
                )
                    CREATE UNIQUE INDEX UX_PlayerItemEvents_Request
                        ON dbo.PlayerItemEvents(UserId, RequestId)
                        WHERE RequestId IS NOT NULL
                """
            )
            cursor.execute(
                """
                IF OBJECT_ID(N'dbo.PlayerActionRequests', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.PlayerActionRequests (
                        UserId INT NOT NULL,
                        RequestId NVARCHAR(36) NOT NULL,
                        Action NVARCHAR(32) NOT NULL,
                        ResponseJson NVARCHAR(MAX) NOT NULL,
                        CreatedAt DATETIME2 NOT NULL
                            CONSTRAINT DF_PlayerActionRequests_CreatedAt DEFAULT SYSUTCDATETIME(),
                        CONSTRAINT PK_PlayerActionRequests PRIMARY KEY (UserId, RequestId),
                        CONSTRAINT FK_PlayerActionRequests_Users FOREIGN KEY (UserId)
                            REFERENCES dbo.Users(Id) ON DELETE CASCADE
                    )
                END
                """
            )
            cursor.execute(
                """
                IF OBJECT_ID(N'dbo.PlayerAttendanceClaims', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.PlayerAttendanceClaims (
                        UserId INT NOT NULL,
                        BusinessDate DATE NOT NULL,
                        ClaimType NVARCHAR(16) NOT NULL,
                        RewardKey NVARCHAR(16) NOT NULL,
                        IsMakeup BIT NOT NULL
                            CONSTRAINT DF_PlayerAttendanceClaims_IsMakeup DEFAULT (0),
                        MakeupGemCost INT NOT NULL
                            CONSTRAINT DF_PlayerAttendanceClaims_MakeupGemCost DEFAULT (0),
                        OnlineSeconds INT NULL,
                        RewardJson NVARCHAR(MAX) NOT NULL,
                        CreatedAtUtc DATETIME2 NOT NULL
                            CONSTRAINT DF_PlayerAttendanceClaims_CreatedAtUtc DEFAULT SYSUTCDATETIME(),
                        CONSTRAINT PK_PlayerAttendanceClaims
                            PRIMARY KEY (UserId, BusinessDate, ClaimType, RewardKey),
                        CONSTRAINT FK_PlayerAttendanceClaims_Users FOREIGN KEY (UserId)
                            REFERENCES dbo.Users(Id) ON DELETE CASCADE,
                        CONSTRAINT CK_PlayerAttendanceClaims_Type
                            CHECK (ClaimType IN (N'monthly', N'online')),
                        CONSTRAINT CK_PlayerAttendanceClaims_Makeup
                            CHECK (MakeupGemCost >= 0),
                        CONSTRAINT CK_PlayerAttendanceClaims_OnlineSeconds
                            CHECK (OnlineSeconds IS NULL OR OnlineSeconds >= 0)
                    )
                END
                IF COL_LENGTH(N'dbo.PlayerAttendanceClaims', N'RewardJson') IS NULL
                    ALTER TABLE dbo.PlayerAttendanceClaims
                        ADD RewardJson NVARCHAR(MAX) NULL;
                IF OBJECT_ID(N'dbo.PlayerOnlinePresence', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.PlayerOnlinePresence (
                        UserId INT NOT NULL,
                        BusinessDate DATE NOT NULL,
                        OnlineSeconds INT NOT NULL
                            CONSTRAINT DF_PlayerOnlinePresence_OnlineSeconds DEFAULT (0),
                        LastHeartbeatAtUtc DATETIME2 NULL,
                        CONSTRAINT PK_PlayerOnlinePresence
                            PRIMARY KEY (UserId, BusinessDate),
                        CONSTRAINT FK_PlayerOnlinePresence_Users FOREIGN KEY (UserId)
                            REFERENCES dbo.Users(Id) ON DELETE CASCADE,
                        CONSTRAINT CK_PlayerOnlinePresence_OnlineSeconds
                            CHECK (OnlineSeconds >= 0)
                    )
                END
                IF OBJECT_ID(N'dbo.PlayerMissionEvents', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.PlayerMissionEvents (
                        UserId INT NOT NULL,
                        EventKey NVARCHAR(80) NOT NULL,
                        EventType NVARCHAR(24) NOT NULL,
                        BusinessDate DATE NOT NULL,
                        Quantity INT NOT NULL,
                        CreatedAtUtc DATETIME2 NOT NULL
                            CONSTRAINT DF_PlayerMissionEvents_CreatedAtUtc
                            DEFAULT SYSUTCDATETIME(),
                        CONSTRAINT PK_PlayerMissionEvents
                            PRIMARY KEY (UserId, EventKey),
                        CONSTRAINT FK_PlayerMissionEvents_Users FOREIGN KEY (UserId)
                            REFERENCES dbo.Users(Id) ON DELETE CASCADE,
                        CONSTRAINT CK_PlayerMissionEvents_Quantity CHECK (Quantity > 0)
                    )
                END
                IF OBJECT_ID(N'dbo.PlayerMissionProgress', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.PlayerMissionProgress (
                        UserId INT NOT NULL,
                        MissionId NVARCHAR(32) NOT NULL,
                        PeriodStart DATE NOT NULL,
                        PeriodEnd DATE NOT NULL,
                        Progress INT NOT NULL
                            CONSTRAINT DF_PlayerMissionProgress_Progress DEFAULT (0),
                        IsClaimed BIT NOT NULL
                            CONSTRAINT DF_PlayerMissionProgress_IsClaimed DEFAULT (0),
                        ClaimedAtUtc DATETIME2 NULL,
                        CONSTRAINT PK_PlayerMissionProgress
                            PRIMARY KEY (UserId, MissionId, PeriodStart),
                        CONSTRAINT FK_PlayerMissionProgress_Users FOREIGN KEY (UserId)
                            REFERENCES dbo.Users(Id) ON DELETE CASCADE,
                        CONSTRAINT CK_PlayerMissionProgress_Progress CHECK (Progress >= 0)
                    )
                END
                IF OBJECT_ID(N'dbo.PlayerActivityPoints', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.PlayerActivityPoints (
                        UserId INT NOT NULL,
                        WeekStart DATE NOT NULL,
                        WeekEnd DATE NOT NULL,
                        Points INT NOT NULL
                            CONSTRAINT DF_PlayerActivityPoints_Points DEFAULT (0),
                        CONSTRAINT PK_PlayerActivityPoints PRIMARY KEY (UserId, WeekStart),
                        CONSTRAINT FK_PlayerActivityPoints_Users FOREIGN KEY (UserId)
                            REFERENCES dbo.Users(Id) ON DELETE CASCADE,
                        CONSTRAINT CK_PlayerActivityPoints_Points CHECK (Points >= 0)
                    )
                END
                IF OBJECT_ID(N'dbo.PlayerActivityChestClaims', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.PlayerActivityChestClaims (
                        UserId INT NOT NULL,
                        WeekStart DATE NOT NULL,
                        WeekEnd DATE NOT NULL,
                        ChestId NVARCHAR(16) NOT NULL,
                        ClaimedAtUtc DATETIME2 NOT NULL
                            CONSTRAINT DF_PlayerActivityChestClaims_ClaimedAtUtc
                            DEFAULT SYSUTCDATETIME(),
                        CONSTRAINT PK_PlayerActivityChestClaims
                            PRIMARY KEY (UserId, WeekStart, ChestId),
                        CONSTRAINT FK_PlayerActivityChestClaims_Users FOREIGN KEY (UserId)
                            REFERENCES dbo.Users(Id) ON DELETE CASCADE
                    )
                END
                IF OBJECT_ID(N'dbo.PlayerShopPackProgress', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.PlayerShopPackProgress (
                        UserId INT NOT NULL,
                        PackId NVARCHAR(32) NOT NULL,
                        CardId NVARCHAR(64) NOT NULL,
                        Quantity INT NOT NULL,
                        CONSTRAINT PK_PlayerShopPackProgress
                            PRIMARY KEY (UserId, PackId, CardId),
                        CONSTRAINT FK_PlayerShopPackProgress_Users FOREIGN KEY (UserId)
                            REFERENCES dbo.Users(Id) ON DELETE CASCADE,
                        CONSTRAINT CK_PlayerShopPackProgress_Quantity CHECK (Quantity > 0)
                    )
                END
                IF OBJECT_ID(N'dbo.PvpBattleReports', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.PvpBattleReports (
                        Id NVARCHAR(64) NOT NULL PRIMARY KEY,
                        UserId INT NOT NULL,
                        MatchId NVARCHAR(64) NOT NULL,
                        Outcome NVARCHAR(16) NOT NULL,
                        ViewerSide NVARCHAR(16) NOT NULL,
                        OpponentUserId INT NULL,
                        OpponentName NVARCHAR(64) NOT NULL,
                        OpponentCharacterId NVARCHAR(64) NULL,
                        PlayerName NVARCHAR(64) NOT NULL,
                        PlayerCharacterId NVARCHAR(64) NULL,
                        EndedAtUtc DATETIME2 NOT NULL
                            CONSTRAINT DF_PvpBattleReports_EndedAtUtc
                            DEFAULT SYSUTCDATETIME(),
                        ReplayData NVARCHAR(MAX) NOT NULL,
                        CONSTRAINT FK_PvpBattleReports_Users FOREIGN KEY (UserId)
                            REFERENCES dbo.Users(Id) ON DELETE CASCADE
                    );
                    CREATE INDEX IX_PvpBattleReports_UserId_EndedAt
                        ON dbo.PvpBattleReports (UserId, EndedAtUtc DESC, Id DESC);
                END
                IF OBJECT_ID(N'dbo.PlayerMailbox', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.PlayerMailbox (
                        Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
                        UserId INT NOT NULL,
                        Category NVARCHAR(32) NOT NULL
                            CONSTRAINT DF_PlayerMailbox_Category DEFAULT (N'system'),
                        Title NVARCHAR(120) NOT NULL,
                        Body NVARCHAR(500) NOT NULL,
                        RewardsJson NVARCHAR(MAX) NOT NULL,
                        SourceKey NVARCHAR(96) NULL,
                        IsRead BIT NOT NULL
                            CONSTRAINT DF_PlayerMailbox_IsRead DEFAULT (0),
                        IsClaimed BIT NOT NULL
                            CONSTRAINT DF_PlayerMailbox_IsClaimed DEFAULT (0),
                        CreatedAtUtc DATETIME2 NOT NULL
                            CONSTRAINT DF_PlayerMailbox_CreatedAtUtc DEFAULT SYSUTCDATETIME(),
                        ReadAtUtc DATETIME2 NULL,
                        ClaimedAtUtc DATETIME2 NULL,
                        CONSTRAINT FK_PlayerMailbox_Users FOREIGN KEY (UserId)
                            REFERENCES dbo.Users(Id) ON DELETE CASCADE
                    );
                    CREATE INDEX IX_PlayerMailbox_UserId_CreatedAt
                        ON dbo.PlayerMailbox (UserId, CreatedAtUtc DESC, Id DESC);
                    CREATE UNIQUE INDEX UX_PlayerMailbox_UserId_SourceKey
                        ON dbo.PlayerMailbox (UserId, SourceKey)
                        WHERE SourceKey IS NOT NULL;
                END
                """
            )
            cursor.execute(
                """
                IF COL_LENGTH(N'dbo.PlayerMissionProgress', N'PeriodEnd') IS NULL
                    ALTER TABLE dbo.PlayerMissionProgress ADD PeriodEnd DATE NULL;
                """
            )
            cursor.execute(
                """
                UPDATE dbo.PlayerMissionProgress
                SET PeriodEnd = CASE
                    WHEN MissionId = N'weekly_attendance'
                        THEN DATEADD(day, 6, PeriodStart)
                    ELSE PeriodStart
                END
                WHERE PeriodEnd IS NULL;
                """
            )
            cursor.execute(
                "ALTER TABLE dbo.PlayerMissionProgress ALTER COLUMN PeriodEnd DATE NOT NULL"
            )
            cursor.execute(
                """
                IF COL_LENGTH(N'dbo.PlayerActivityPoints', N'WeekEnd') IS NULL
                    ALTER TABLE dbo.PlayerActivityPoints ADD WeekEnd DATE NULL;
                """
            )
            cursor.execute(
                """
                UPDATE dbo.PlayerActivityPoints
                SET WeekEnd = DATEADD(day, 6, WeekStart)
                WHERE WeekEnd IS NULL;
                """
            )
            cursor.execute(
                "ALTER TABLE dbo.PlayerActivityPoints ALTER COLUMN WeekEnd DATE NOT NULL"
            )
            cursor.execute(
                """
                IF COL_LENGTH(N'dbo.PlayerActivityChestClaims', N'WeekEnd') IS NULL
                    ALTER TABLE dbo.PlayerActivityChestClaims ADD WeekEnd DATE NULL;
                """
            )
            cursor.execute(
                """
                UPDATE dbo.PlayerActivityChestClaims
                SET WeekEnd = DATEADD(day, 6, WeekStart)
                WHERE WeekEnd IS NULL;
                """
            )
            cursor.execute(
                "ALTER TABLE dbo.PlayerActivityChestClaims ALTER COLUMN WeekEnd DATE NOT NULL"
            )
            cursor.execute(
                """
                INSERT INTO dbo.PlayerCharacters (UserId, CharacterId, UnlockedAtLevel)
                SELECT users.Id, users.SelectedCharacterId, 1
                FROM dbo.Users users
                WHERE users.SelectedCharacterId IN (
                    N'kaiba-seto', N'muto-yugi', N'jonouchi-katsuya'
                )
                    AND NOT EXISTS (
                        SELECT 1 FROM dbo.PlayerCharacters unlocked
                        WHERE unlocked.UserId = users.Id
                            AND unlocked.CharacterId = users.SelectedCharacterId
                    )
                """
            )
        _schema_ready = True


def _database_error(error):
    app.logger.error("SQL Server operation failed: %s", error)
    return jsonify(
        error="Không thể kết nối hoặc khởi tạo cơ sở dữ liệu. Hãy kiểm tra SQL Server, ODBC Driver và cấu hình backend/.env."
    ), 503


def _request_data():
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


def _current_user():
    user_id = session.get("user_id")
    username = session.get("username")
    if (
        not isinstance(user_id, int)
        or not isinstance(username, str)
        or session.get("app_instance_id") != _app_instance_id
    ):
        return None
    player_name = session.get("player_name")
    if not isinstance(player_name, str) or not player_name.strip():
        player_name = username
    character_id = session.get("selected_character_id")
    if not isinstance(character_id, str) or character_id not in CHARACTER_IDS:
        character_id = None
    avatar_id = session.get("selected_avatar_id")
    if not isinstance(avatar_id, str) or avatar_id not in AVATAR_ITEM_IDS:
        avatar_id = None
    return {
        "id": user_id,
        "username": username,
        "player_name": player_name,
        "selected_character_id": character_id,
        "selected_avatar_id": avatar_id,
    }


def _load_card_data():
    with CARD_DATA_PATH.open("r", encoding="utf-8") as card_file:
        data = json.load(card_file)
    if not isinstance(data, dict) or not isinstance(data.get("cards"), list):
        raise ValueError("Dữ liệu cards.json không hợp lệ.")
    return data


def _load_card_catalog():
    return _load_card_data()["cards"]


def _shop_pack_cards(definition, catalog=None):
    cards = _load_card_catalog() if catalog is None else catalog
    card_pack_id = definition.get("card_pack_id")
    if card_pack_id:
        return [
            card
            for card in cards
            if card_pack_id in card.get("packIds", [])
        ]

    character_id = definition.get("character_id")
    if not character_id:
        return []
    return [
        card
        for card in cards
        if character_id in card.get("characterIds", [])
    ]


def _shop_pack_card_price(definition, card):
    custom_prices = definition.get("prices_by_card_id")
    if isinstance(custom_prices, dict) and card.get("id") in custom_prices:
        price = custom_prices[card.get("id")]
    else:
        rarity = str(card.get("rarity") or "").strip().upper()
        prices_by_rarity = definition.get("prices_by_rarity")
        if prices_by_rarity is not None:
            price = prices_by_rarity.get(rarity)
            if price is None:
                raise ValueError("Gói bài chưa cấu hình giá cho cấp độ lá bài này.")
        else:
            price = {
                "item_id": definition.get("price_item_id"),
                "quantity": definition.get("price_per_card"),
            }
    if not isinstance(price, dict):
        raise ValueError("Dữ liệu giá đổi lá bài trong gói không hợp lệ.")
    item_id = price.get("item_id")
    quantity = price.get("quantity")
    if (
        item_id not in INVENTORY_ITEMS
        or not isinstance(quantity, int)
        or isinstance(quantity, bool)
        or quantity < 1
    ):
        raise ValueError("Dữ liệu giá đổi lá bài trong gói không hợp lệ.")
    return item_id, quantity


def _deck_filter_options(catalog):
    rarities = {"R", "SR", "UR", "GR"}
    levels = {str(level) for level in range(1, 13)}
    attributes = {"DIVINE"}
    races = set()
    rarity_aliases = {
        "RARE": "R",
        "SUPER RARE": "SR",
        "ULTRA RARE": "UR",
        "GOLD RARE": "GR",
    }

    for card in catalog:
        rarity = str(card.get("rarity") or "").strip().upper()
        rarities.add(rarity_aliases.get(rarity, rarity) or "Chưa phân loại")

        level = card.get("level")
        link_rating = (
            card.get("linkRating")
            or card.get("link_rating")
            or card.get("linkValue")
            or card.get("link_value")
            or card.get("link")
        )
        if link_rating is None and not str(level or "").upper().startswith("LINK"):
            if level not in (None, ""):
                levels.add(str(level))

        if card.get("attribute"):
            attributes.add(card["attribute"])
        race = card.get("race")
        if race and race != "Chưa phân loại":
            races.add(race)

    return {
        "rarities": sorted(rarities, key=lambda value: (
            ["R", "SR", "UR", "GR"].index(value)
            if value in {"R", "SR", "UR", "GR"}
            else 4,
            value,
        )),
        "levels": sorted(
            levels - {"Chưa phân loại"},
            key=lambda value: (not value.isdigit(), int(value) if value.isdigit() else value),
        ),
        "attributes": sorted(attributes),
        "races": sorted(races, key=str.casefold),
    }


def _level_for_experience(experience):
    return max(
        level for level, threshold in LEVEL_THRESHOLDS.items()
        if experience >= threshold
    )


def _experience_after_items(current_experience, quantity):
    gained = EXP_PER_ITEM * quantity
    total = current_experience + gained
    return total, gained, min(MAX_LEVEL, _level_for_experience(total))


def _pack_payment(pack_count, tokens_available, gold_available, gems_available):
    tokens_used = min(pack_count, tokens_available)
    remaining_packs = pack_count - tokens_used
    gold_cost = remaining_packs * GOLD_PACK_PRICE
    gem_cost = remaining_packs * GEM_PACK_PRICE

    if remaining_packs == 0:
        return tokens_used, None, 0
    if gold_available >= gold_cost:
        return tokens_used, "Gold", gold_cost
    return tokens_used, "Gems", gem_cost


def _progress_state(cursor, user_id):
    row = cursor.execute(
        "SELECT Experience, Level, SelectedCharacterId FROM dbo.Users WHERE Id = ?",
        user_id,
    ).fetchone()
    if not row:
        return None

    experience = max(0, int(row.Experience))
    level = _level_for_experience(experience)
    if level != int(row.Level):
        cursor.execute("UPDATE dbo.Users SET Level = ? WHERE Id = ?", level, user_id)
    next_threshold = LEVEL_THRESHOLDS.get(level, LEVEL_THRESHOLDS[MAX_LEVEL])
    current_threshold = LEVEL_THRESHOLDS[level]
    return {
        "level": level,
        "experience": experience,
        "current_level_experience": current_threshold,
        "next_level_experience": next_threshold,
        "progress_experience": experience - current_threshold,
        "progress_required": max(0, next_threshold - current_threshold),
        "max_level": level >= MAX_LEVEL,
        "level_thresholds": LEVEL_THRESHOLDS,
        "selected_character_id": row.SelectedCharacterId,
    }


def _unlocked_character_ids(cursor, user_id):
    return [
        row.CharacterId
        for row in cursor.execute(
            "SELECT CharacterId FROM dbo.PlayerCharacters WHERE UserId = ?",
            user_id,
        ).fetchall()
    ]


def _character_unlock_levels(selected_character_id):
    if selected_character_id not in STARTER_CHARACTER_IDS:
        return {}
    selected_index = STARTER_CHARACTER_IDS.index(selected_character_id)
    remaining = STARTER_CHARACTER_IDS[selected_index + 1:] + STARTER_CHARACTER_IDS[:selected_index]
    return {
        selected_character_id: 1,
        remaining[0]: 5,
        remaining[1]: 10,
    }


def _starter_character_id(cursor, user_id, fallback_character_id=None):
    row = cursor.execute(
        """
        SELECT TOP (1) CharacterId
        FROM dbo.PlayerCharacters
        WHERE UserId = ?
        ORDER BY UnlockedAtLevel ASC
        """,
        user_id,
    ).fetchone()
    if row and row.CharacterId in STARTER_CHARACTER_IDS:
        return row.CharacterId
    return fallback_character_id


def _apply_level_unlocks(cursor, user_id, old_level, new_level):
    if new_level <= old_level:
        return []
    selected = cursor.execute(
        "SELECT SelectedCharacterId FROM dbo.Users WHERE Id = ?",
        user_id,
    ).fetchone()
    if not selected:
        return []
    starter_id = _starter_character_id(
        cursor, user_id, selected.SelectedCharacterId
    )
    unlock_levels = _character_unlock_levels(starter_id)
    unlocked = []
    for character_id, required_level in unlock_levels.items():
        if not old_level < required_level <= new_level:
            continue
        exists = cursor.execute(
            """
            SELECT 1 FROM dbo.PlayerCharacters
            WHERE UserId = ? AND CharacterId = ?
            """,
            user_id,
            character_id,
        ).fetchone()
        if exists:
            continue
        cursor.execute(
            """
            INSERT INTO dbo.PlayerCharacters (UserId, CharacterId, UnlockedAtLevel)
            VALUES (?, ?, ?)
            """,
            user_id,
            character_id,
            required_level,
        )
        unlocked.append(character_id)
    return unlocked


def _grant_inventory_item(cursor, user_id, item_id, quantity, source, request_id=None):
    if item_id not in INVENTORY_ITEMS or not isinstance(quantity, int) or quantity <= 0:
        raise ValueError("Vật phẩm hoặc số lượng cấp không hợp lệ.")
    source = INVENTORY_SOURCE_LABELS.get(item_id, source)
    if request_id:
        previous = cursor.execute(
            """
            SELECT 1 FROM dbo.PlayerItemEvents
            WHERE UserId = ? AND RequestId = ?
            """,
            user_id,
            request_id,
        ).fetchone()
        if previous:
            return False

    result = cursor.execute(
        "UPDATE dbo.PlayerInventory SET Quantity = Quantity + ? WHERE UserId = ? AND ItemId = ?",
        quantity,
        user_id,
        item_id,
    )
    if result.rowcount == 0:
        cursor.execute(
            "INSERT INTO dbo.PlayerInventory (UserId, ItemId, Quantity) VALUES (?, ?, ?)",
            user_id,
            item_id,
            quantity,
        )
    cursor.execute(
        """
        INSERT INTO dbo.PlayerItemEvents (UserId, ItemId, Quantity, Source, RequestId)
        VALUES (?, ?, ?, ?, ?)
        """,
        user_id,
        item_id,
        quantity,
        source,
        request_id,
    )
    return True


def _inventory_state(cursor, user_id):
    rows = cursor.execute(
        """
        SELECT inventory.ItemId, inventory.Quantity,
            (
                SELECT TOP 1 events.Source
                FROM dbo.PlayerItemEvents events
                WHERE events.UserId = inventory.UserId
                    AND events.ItemId = inventory.ItemId
                    AND events.Quantity > 0
                ORDER BY events.Id DESC
            ) AS Source
        FROM dbo.PlayerInventory inventory
        WHERE inventory.UserId = ?
        ORDER BY inventory.ItemId
        """,
        user_id,
    ).fetchall()
    return [
        {
            "id": row.ItemId,
            **INVENTORY_ITEMS[row.ItemId],
            "quantity": int(row.Quantity),
            "source": INVENTORY_SOURCE_LABELS.get(
                row.ItemId,
                row.Source or "Chưa ghi nhận nguồn nhận",
            ),
        }
        for row in rows
        if row.ItemId in INVENTORY_ITEMS and int(row.Quantity) > 0
    ]


def _fragment_merge_recipe(item_id):
    recipe = FRAGMENT_MERGE_RECIPES.get(item_id)
    if recipe:
        return recipe
    if item_id == "gr_fragment":
        raise ValueError("Mảnh GR là cấp cao nhất, không thể ghép tiếp.")
    raise ValueError("Loại mảnh không hợp lệ.")


def _card_fragment_item(card):
    rarity = str(card.get("rarity") or "").strip().upper()
    item_id = CARD_RARITY_FRAGMENT_ITEMS.get(rarity)
    if not item_id:
        raise ValueError("Chỉ có thể tách bài có độ hiếm R, SR, UR hoặc GR.")
    return item_id


def _available_card_quantity(owned_quantity, deck_quantity):
    return max(0, int(owned_quantity) - int(deck_quantity))


def _request_id(data):
    value = data.get("request_id")
    if not isinstance(value, str):
        return None
    try:
        return str(uuid.UUID(value))
    except ValueError:
        return None


def _previous_action_response(cursor, user_id, request_id, action):
    row = cursor.execute(
        """
        SELECT Action, ResponseJson FROM dbo.PlayerActionRequests
        WHERE UserId = ? AND RequestId = ?
        """,
        user_id,
        request_id,
    ).fetchone()
    if not row:
        return None
    if row.Action != action:
        raise ActionRequestConflict("Mã giao dịch đã được sử dụng cho thao tác khác.")
    return json.loads(row.ResponseJson)


def _store_action_response(cursor, user_id, request_id, action, result):
    cursor.execute(
        """
        INSERT INTO dbo.PlayerActionRequests (UserId, RequestId, Action, ResponseJson)
        VALUES (?, ?, ?, ?)
        """,
        user_id,
        request_id,
        action,
        json.dumps(result, ensure_ascii=False),
    )


def _attendance_snapshot(cursor, user_id, business_now=None):
    business_now = business_now or _business_datetime()
    today = business_now.date()
    month_start = date(today.year, today.month, 1)
    next_month = (
        date(today.year + 1, 1, 1)
        if today.month == 12
        else date(today.year, today.month + 1, 1)
    )
    monthly_claim_rows = cursor.execute(
        """
        SELECT BusinessDate, IsMakeup, MakeupGemCost, CreatedAtUtc
        FROM dbo.PlayerAttendanceClaims
        WHERE UserId = ? AND ClaimType = N'monthly'
            AND BusinessDate >= ? AND BusinessDate < ?
        ORDER BY BusinessDate
        """,
        user_id,
        month_start,
        next_month,
    ).fetchall()
    online_row = cursor.execute(
        """
        SELECT OnlineSeconds FROM dbo.PlayerOnlinePresence
        WHERE UserId = ? AND BusinessDate = ?
        """,
        user_id,
        today,
    ).fetchone()
    online_claim_rows = cursor.execute(
        """
        SELECT RewardKey FROM dbo.PlayerAttendanceClaims
        WHERE UserId = ? AND BusinessDate = ? AND ClaimType = N'online'
        """,
        user_id,
        today,
    ).fetchall()
    wallet = cursor.execute(
        "SELECT Gold, Gems FROM dbo.Users WHERE Id = ?",
        user_id,
    ).fetchone()
    if not wallet:
        return None

    makeup_count = sum(1 for row in monthly_claim_rows if row.IsMakeup)
    return {
        "business_date": today.isoformat(),
        "server_now": business_now.isoformat(),
        "year": today.year,
        "month": today.month,
        "days_in_month": calendar.monthrange(today.year, today.month)[1],
        "monthly_rewards": [
            {"day": day, "reward": _monthly_attendance_reward(day)}
            for day in range(1, calendar.monthrange(today.year, today.month)[1] + 1)
        ],
        "monthly_claims": [
            {
                "day": row.BusinessDate.day,
                "is_makeup": bool(row.IsMakeup),
                "makeup_gem_cost": int(row.MakeupGemCost),
                "received_at": _business_datetime(row.CreatedAtUtc).isoformat(),
            }
            for row in monthly_claim_rows
        ],
        "monthly_claimed_count": len(monthly_claim_rows),
        "makeup_count": makeup_count,
        "makeup_cost": _makeup_attendance_cost(makeup_count),
        "wallet": {"gold": int(wallet.Gold), "gems": int(wallet.Gems)},
        "online_seconds": int(online_row.OnlineSeconds) if online_row else 0,
        "online_milestones": _online_attendance_milestones(
            row.RewardKey for row in online_claim_rows
        ),
    }


def _record_online_heartbeat(cursor, user_id, now_utc):
    if now_utc.tzinfo is None:
        now_utc = now_utc.replace(tzinfo=timezone.utc)
    else:
        now_utc = now_utc.astimezone(timezone.utc)
    database_now = now_utc.replace(tzinfo=None)
    today = now_utc.astimezone(BUSINESS_TIMEZONE).date()
    latest = cursor.execute(
        """
        SELECT TOP (1) BusinessDate, LastHeartbeatAtUtc
        FROM dbo.PlayerOnlinePresence
        WHERE UserId = ? AND LastHeartbeatAtUtc IS NOT NULL
        ORDER BY BusinessDate DESC
        """,
        user_id,
    ).fetchone()

    if latest:
        previous_heartbeat = latest.LastHeartbeatAtUtc.replace(tzinfo=timezone.utc)
        elapsed = (now_utc - previous_heartbeat).total_seconds()
        if 0 < elapsed <= ONLINE_HEARTBEAT_MAX_GAP_SECONDS:
            for business_day, seconds in _split_online_seconds(
                previous_heartbeat, now_utc
            ).items():
                updated = cursor.execute(
                    """
                    UPDATE dbo.PlayerOnlinePresence
                    SET OnlineSeconds = OnlineSeconds + ?
                    WHERE UserId = ? AND BusinessDate = ?
                    """,
                    seconds,
                    user_id,
                    business_day,
                )
                if updated.rowcount == 0:
                    cursor.execute(
                        """
                        INSERT INTO dbo.PlayerOnlinePresence
                            (UserId, BusinessDate, OnlineSeconds)
                        VALUES (?, ?, ?)
                        """,
                        user_id,
                        business_day,
                        seconds,
                    )

    updated_today = cursor.execute(
        """
        UPDATE dbo.PlayerOnlinePresence
        SET LastHeartbeatAtUtc = ?
        WHERE UserId = ? AND BusinessDate = ?
        """,
        database_now,
        user_id,
        today,
    )
    if updated_today.rowcount == 0:
        cursor.execute(
            """
            INSERT INTO dbo.PlayerOnlinePresence
                (UserId, BusinessDate, OnlineSeconds, LastHeartbeatAtUtc)
            VALUES (?, ?, 0, ?)
            """,
            user_id,
            today,
            database_now,
        )


def _apply_attendance_rewards(cursor, user_id, rewards, source, request_id):
    result = []
    for kind, amount in rewards:
        reward = _attendance_reward(kind, amount)
        if kind in {"gold", "gems"}:
            column = "Gold" if kind == "gold" else "Gems"
            cursor.execute(
                f"UPDATE dbo.Users SET {column} = {column} + ? WHERE Id = ?",
                amount,
                user_id,
            )
        else:
            item_request_id = str(uuid.uuid5(uuid.UUID(request_id), kind))
            _grant_inventory_item(
                cursor,
                user_id,
                kind,
                amount,
                source,
                item_request_id,
            )
        result.append(reward)
    return result


MAILBOX_MAX_COUNT = 100


def _mailbox_reward_pairs(rewards_json):
    try:
        parsed = json.loads(rewards_json or "[]")
    except (TypeError, ValueError):
        return []
    pairs = []
    for entry in parsed:
        if isinstance(entry, (list, tuple)) and len(entry) == 2:
            kind, amount = str(entry[0]), int(entry[1])
        elif isinstance(entry, dict) and "kind" in entry and "amount" in entry:
            kind, amount = str(entry["kind"]), int(entry["amount"])
        else:
            continue
        if amount > 0:
            pairs.append((kind, amount))
    return pairs


def _mailbox_rewards_payload(rewards_json):
    return [
        _attendance_reward(kind, amount)
        for kind, amount in _mailbox_reward_pairs(rewards_json)
    ]


def _enforce_mailbox_limit(cursor, user_id, limit=MAILBOX_MAX_COUNT):
    cursor.execute(
        """
        DELETE FROM dbo.PlayerMailbox
        WHERE UserId = ?
          AND Id NOT IN (
              SELECT TOP (?) Id
              FROM dbo.PlayerMailbox
              WHERE UserId = ?
              ORDER BY CreatedAtUtc DESC, Id DESC
          )
        """,
        user_id,
        limit,
        user_id,
    )


def _insert_mailbox_mail(
    cursor,
    user_id,
    *,
    title,
    body,
    reward_pairs,
    category="system",
    source_key=None,
):
    if source_key:
        existing = cursor.execute(
            "SELECT 1 FROM dbo.PlayerMailbox WHERE UserId = ? AND SourceKey = ?",
            user_id,
            source_key,
        ).fetchone()
        if existing:
            return False

    payload_json = json.dumps(
        [[kind, int(amount)] for kind, amount in reward_pairs],
        ensure_ascii=False,
    )
    cursor.execute(
        """
        INSERT INTO dbo.PlayerMailbox
            (UserId, Category, Title, Body, RewardsJson, SourceKey)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        user_id,
        category,
        title,
        body,
        payload_json,
        source_key,
    )
    _enforce_mailbox_limit(cursor, user_id, MAILBOX_MAX_COUNT)
    return True


def _sync_unclaimed_online_attendance_to_mailbox(cursor, user_id, business_now=None):
    business_now = business_now or _business_datetime()
    today = business_now.date()
    yesterday = today - timedelta(days=1)
    presence_rows = cursor.execute(
        """
        SELECT BusinessDate, OnlineSeconds
        FROM dbo.PlayerOnlinePresence
        WHERE UserId = ? AND BusinessDate = ? AND OnlineSeconds >= 300
        """,
        user_id,
        yesterday,
    ).fetchall()
    if not presence_rows:
        return 0

    claimed_rows = cursor.execute(
        """
        SELECT BusinessDate, RewardKey
        FROM dbo.PlayerAttendanceClaims
        WHERE UserId = ? AND ClaimType = N'online' AND BusinessDate = ?
        """,
        user_id,
        yesterday,
    ).fetchall()
    claimed_keys = {(row.BusinessDate, str(row.RewardKey)) for row in claimed_rows}

    created_count = 0
    for presence in presence_rows:
        bdate = presence.BusinessDate
        online_seconds = int(presence.OnlineSeconds)
        date_text = bdate.strftime("%d/%m/%Y")
        for milestone in ONLINE_ATTENDANCE_MILESTONES:
            minutes = int(milestone["minutes"])
            key = str(minutes)
            if online_seconds < minutes * 60 or (bdate, key) in claimed_keys:
                continue

            reward_pairs = list(milestone["rewards"])
            source_key = f"online_rollover:{bdate.isoformat()}:{minutes}"
            inserted = _insert_mailbox_mail(
                cursor,
                user_id,
                title=f"Quà Online {minutes} phút",
                body=(
                    f"Bạn đã hoàn thành mốc điểm danh online {minutes} phút "
                    f"ngày {date_text} nhưng chưa nhận. Phần thưởng được gửi bù vào hộp thư."
                ),
                reward_pairs=reward_pairs,
                category="system",
                source_key=source_key,
            )
            cursor.execute(
                """
                INSERT INTO dbo.PlayerAttendanceClaims
                    (UserId, BusinessDate, ClaimType, RewardKey, IsMakeup,
                        MakeupGemCost, OnlineSeconds, RewardJson)
                VALUES (?, ?, N'online', ?, 0, 0, ?, ?)
                """,
                user_id,
                bdate,
                key,
                online_seconds,
                json.dumps(
                    [_attendance_reward(k, a) for k, a in reward_pairs],
                    ensure_ascii=False,
                ),
            )
            claimed_keys.add((bdate, key))
            if inserted:
                created_count += 1
    return created_count


def _serialize_mailbox_row(row, today):
    created_local = _business_datetime(row.CreatedAtUtc)
    date_label = (
        "Hôm nay"
        if created_local.date() == today
        else created_local.strftime("%d/%m/%Y")
    )
    return {
        "id": int(row.Id),
        "category": row.Category or "system",
        "category_label": "Hệ thống",
        "title": row.Title,
        "body": row.Body,
        "rewards": _mailbox_rewards_payload(row.RewardsJson),
        "is_read": bool(row.IsRead),
        "is_claimed": bool(row.IsClaimed),
        "created_at": created_local.isoformat(),
        "date_label": date_label,
    }


def _mailbox_snapshot(cursor, user_id, business_now=None):
    business_now = business_now or _business_datetime()
    today = business_now.date()
    _sync_unclaimed_online_attendance_to_mailbox(cursor, user_id, business_now)
    rows = cursor.execute(
        """
        SELECT TOP (?)
            Id, Category, Title, Body, RewardsJson,
            IsRead, IsClaimed, CreatedAtUtc
        FROM dbo.PlayerMailbox
        WHERE UserId = ?
        ORDER BY CreatedAtUtc DESC, Id DESC
        """,
        MAILBOX_MAX_COUNT,
        user_id,
    ).fetchall()
    mails = [_serialize_mailbox_row(row, today) for row in rows]
    unread_count = sum(1 for item in mails if not item["is_read"])
    unclaimed_count = sum(
        1 for item in mails if not item["is_claimed"] and item["rewards"]
    )
    badge_count = unread_count
    return {
        "mails": mails,
        "total_count": len(mails),
        "max_count": MAILBOX_MAX_COUNT,
        "unread_count": unread_count,
        "unclaimed_count": unclaimed_count,
        "badge_count": badge_count,
    }


def _merge_mailbox_rewards(rewards_list):
    merged = {}
    order = []
    for reward in rewards_list:
        kind = reward["kind"]
        if kind not in merged:
            merged[kind] = dict(reward)
            order.append(kind)
        else:
            merged[kind]["amount"] += int(reward["amount"])
    return [merged[kind] for kind in order]


def _week_start(day):
    return day - timedelta(days=day.weekday())


def _mission_period_start(mission_id, business_date):
    if MISSION_REWARDS[mission_id]["cycle"] == "weekly":
        return _week_start(business_date)
    return business_date


def _mission_period_end(mission_id, business_date):
    period_start = _mission_period_start(mission_id, business_date)
    if MISSION_REWARDS[mission_id]["cycle"] == "weekly":
        return period_start + timedelta(days=6)
    return period_start


def _mission_reward_payload(reward_entries):
    return [
        {
            "kind": kind,
            "name": QUEST_REWARD_DEFINITIONS[kind]["name"],
            "image": QUEST_REWARD_DEFINITIONS[kind]["image"],
            "amount": amount,
        }
        for kind, amount in reward_entries
    ]


def _upsert_mission_progress(cursor, user_id, mission_id, business_date, amount):
    mission = MISSION_REWARDS[mission_id]
    period_start = _mission_period_start(mission_id, business_date)
    updated = cursor.execute(
        """
        UPDATE dbo.PlayerMissionProgress
        SET Progress = CASE
            WHEN Progress + ? > ? THEN ?
            ELSE Progress + ?
        END
        WHERE UserId = ? AND MissionId = ? AND PeriodStart = ?
        """,
        amount,
        mission["target"],
        mission["target"],
        amount,
        user_id,
        mission_id,
        period_start,
    )
    if updated.rowcount == 0:
        cursor.execute(
            """
            INSERT INTO dbo.PlayerMissionProgress
                    (UserId, MissionId, PeriodStart, PeriodEnd, Progress)
                VALUES (?, ?, ?, ?, ?)
            """,
            user_id,
            mission_id,
            period_start,
            _mission_period_end(mission_id, business_date),
            min(amount, mission["target"]),
        )


def _record_mission_event(cursor, user_id, event_key, event_type, quantity, business_date):
    if event_type not in {"login", "attendance", "pack_purchase", "ai_duel_complete"} or quantity < 1:
        raise ValueError("Sự kiện nhiệm vụ không hợp lệ.")
    existing = cursor.execute(
        """
        SELECT 1 FROM dbo.PlayerMissionEvents
        WHERE UserId = ? AND EventKey = ?
        """,
        user_id,
        event_key,
    ).fetchone()
    if existing:
        return False

    cursor.execute(
        """
        INSERT INTO dbo.PlayerMissionEvents
            (UserId, EventKey, EventType, BusinessDate, Quantity)
        VALUES (?, ?, ?, ?, ?)
        """,
        user_id,
        event_key,
        event_type,
        business_date,
        quantity,
    )
    if event_type == "login":
        _upsert_mission_progress(cursor, user_id, "daily_login", business_date, 1)
    elif event_type == "attendance":
        _upsert_mission_progress(cursor, user_id, "daily_attendance", business_date, 1)
        _upsert_mission_progress(cursor, user_id, "weekly_attendance", business_date, 1)
    elif event_type == "ai_duel_complete":
        _upsert_mission_progress(cursor, user_id, "daily_ai_duel", business_date, 1)
    else:
        _upsert_mission_progress(cursor, user_id, "daily_pack", business_date, 1)
    return True


def _record_ai_duel_mission_completion(user_id, match_id):
    """Chỉ ghi nhận nhiệm vụ Đấu với máy khi trận kết thúc hợp lệ (thắng, thua hoặc đầu hàng)."""
    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            _record_mission_event(
                cursor,
                int(user_id),
                f"ai_duel:{match_id}",
                "ai_duel_complete",
                1,
                _business_datetime().date(),
            )
            connection.commit()
    except Exception as error:
        app.logger.warning("Could not record AI duel mission for user %s: %s", user_id, error)


def _add_activity_points(cursor, user_id, business_date, amount):
    week_start = _week_start(business_date)
    updated = cursor.execute(
        """
        UPDATE dbo.PlayerActivityPoints
        SET Points = Points + ?
        WHERE UserId = ? AND WeekStart = ?
        """,
        amount,
        user_id,
        week_start,
    )
    if updated.rowcount == 0:
        cursor.execute(
            """
            INSERT INTO dbo.PlayerActivityPoints (UserId, WeekStart, WeekEnd, Points)
            VALUES (?, ?, ?, ?)
            """,
            user_id,
            week_start,
            week_start + timedelta(days=6),
            amount,
        )


def _mission_snapshot(cursor, user_id, business_now=None):
    business_now = business_now or _business_datetime()
    business_date = business_now.date()
    week_start = _week_start(business_date)
    if not cursor.execute(
        "SELECT Id FROM dbo.Users WHERE Id = ?",
        user_id,
    ).fetchone():
        return None
    point_row = cursor.execute(
        """
        SELECT Points FROM dbo.PlayerActivityPoints
        WHERE UserId = ? AND WeekStart = ?
        """,
        user_id,
        week_start,
    ).fetchone()
    points = int(point_row.Points) if point_row else 0
    claimed_chests = {
        row.ChestId
        for row in cursor.execute(
            """
            SELECT ChestId FROM dbo.PlayerActivityChestClaims
            WHERE UserId = ? AND WeekStart = ?
            """,
            user_id,
            week_start,
        ).fetchall()
    }

    missions = []
    for mission_id, definition in MISSION_REWARDS.items():
        period_start = _mission_period_start(mission_id, business_date)
        row = cursor.execute(
            """
            SELECT Progress, IsClaimed
            FROM dbo.PlayerMissionProgress
            WHERE UserId = ? AND MissionId = ? AND PeriodStart = ?
            """,
            user_id,
            mission_id,
            period_start,
        ).fetchone()
        progress = int(row.Progress) if row else 0
        claimed = bool(row.IsClaimed) if row else False
        missions.append({
            "id": mission_id,
            "name": definition["name"],
            "description": definition["description"],
            "cycle": definition["cycle"],
            "period_start": period_start.isoformat(),
            "progress": progress,
            "target": definition["target"],
            "claimed": claimed,
            "claimable": progress >= definition["target"] and not claimed,
            "rewards": _mission_reward_payload(definition["rewards"]),
        })

    chests = []
    for chest in ACTIVITY_CHESTS:
        claimed = chest["id"] in claimed_chests
        chests.append({
            **chest,
            "threshold": chest["threshold"],
            "claimed": claimed,
            "unlocked": points >= chest["threshold"],
            "rewards": _mission_reward_payload(chest["rewards"]),
        })
    pending_rewards = sum(1 for mission in missions if mission["claimable"])
    pending_rewards += sum(
        1 for chest in chests if chest["unlocked"] and not chest["claimed"]
    )
    return {
        "server_now": business_now.isoformat(),
        "business_date": business_date.isoformat(),
        "week_start": week_start.isoformat(),
        "week_end": (week_start + timedelta(days=6)).isoformat(),
        "activity_points": points,
        "missions": missions,
        "chests": chests,
        "pending_rewards": pending_rewards,
    }


def _grant_quest_rewards(cursor, user_id, reward_entries, source, request_id, business_date):
    granted = _mission_reward_payload(reward_entries)
    for kind, amount in reward_entries:
        if kind == "activity_points":
            _add_activity_points(cursor, user_id, business_date, amount)
        elif kind in {"gold", "gems"}:
            column = "Gold" if kind == "gold" else "Gems"
            cursor.execute(
                f"UPDATE dbo.Users SET {column} = {column} + ? WHERE Id = ?",
                amount,
                user_id,
            )
        else:
            item_request_id = str(uuid.uuid5(uuid.UUID(request_id), kind))
            _grant_inventory_item(
                cursor,
                user_id,
                kind,
                amount,
                source,
                item_request_id,
            )
    return granted


def _item_shop_catalog():
    """Return authoritative metadata and pricing for purchasable items."""
    rename_card = INVENTORY_ITEMS["rename_card"]
    catalog = {
        "rename_card": {
            "id": "rename_card",
            "name": rename_card["name"],
            "description": rename_card["description"],
            "image": rename_card["image"],
            "unit_price": RENAME_CARD_GEM_PRICE,
            "currency": "gems",
            "max_quantity": MAX_RENAME_CARD_PURCHASE,
            "max_inventory": 2147483647,
        }
    }
    for avatar_id in AVATAR_ITEM_IDS:
        item = INVENTORY_ITEMS[avatar_id]
        catalog[avatar_id] = {
            "id": avatar_id,
            "name": item["name"],
            "description": item["description"],
            "image": item["image"],
            "unit_price": int(item["avatar_price"]),
            "currency": "gold",
            "max_quantity": 1,
            "max_inventory": 1,
            "kind": "avatar",
        }
    return catalog


def _shop_state(cursor, user_id):
    wallet = cursor.execute(
        "SELECT Gold, Gems FROM dbo.Users WHERE Id = ?", user_id
    ).fetchone()
    if not wallet:
        return None
    token_row = cursor.execute(
        """
        SELECT Quantity FROM dbo.PlayerInventory
        WHERE UserId = ? AND ItemId = N'character_card'
        """,
        user_id,
    ).fetchone()
    unlocked = set(_unlocked_character_ids(cursor, user_id))

    quantities = {
        row.CardId: int(row.Quantity)
        for row in cursor.execute(
            "SELECT CardId, Quantity FROM dbo.PlayerCards WHERE UserId = ?",
            user_id,
        ).fetchall()
    }
    pack_progress = {
        (row.PackId, row.CardId): int(row.Quantity)
        for row in cursor.execute(
            "SELECT PackId, CardId, Quantity FROM dbo.PlayerShopPackProgress WHERE UserId = ?",
            user_id,
        ).fetchall()
    }
    catalog = _load_card_catalog()
    packs = []
    for pack_id, definition in SHOP_PACKS.items():
        pack_cards = []
        for card in _shop_pack_cards(definition, catalog):
            owned_quantity = quantities.get(card["id"], 0)
            drawn_quantity = pack_progress.get((pack_id, card["id"]), 0)
            pack_card = {
                **card,
                "ownedQuantity": owned_quantity,
                "remainingQuantity": _remaining_card_copies(card, drawn_quantity),
            }
            if definition.get("purchase_mode") == "single_card":
                price_item_id, price_per_card = _shop_pack_card_price(
                    definition, card
                )
                pack_card["price_item_id"] = price_item_id
                pack_card["price_per_card"] = price_per_card
            pack_cards.append(pack_card)
        packs.append({
            "id": pack_id,
            **definition,
            "unlocked": (
                not definition.get("unlock_character_id")
                or definition["unlock_character_id"] in unlocked
            ),
            "cards": pack_cards,
        })

    return {
        "wallet": {"gold": int(wallet.Gold), "gems": int(wallet.Gems)},
        "character_cards": int(token_row.Quantity) if token_row else 0,
        "purchase_options": {
            "gold_per_pack": GOLD_PACK_PRICE,
            "gem_per_pack": GEM_PACK_PRICE,
            "pack_counts": list(PACK_COUNTS),
            "max_pack_count": 50,
        },
        "item_shop": _item_shop_catalog(),
        "inventory": _inventory_state(cursor, user_id),
        "packs": packs,
    }


def _is_new_card_eligible(card):
    return bool(card.get("id"))


def _card_copy_limit(card):
    max_copies = card.get("maxCopies", 3)
    if (
        not isinstance(max_copies, int)
        or isinstance(max_copies, bool)
        or max_copies < 1
    ):
        raise ValueError("Dữ liệu giới hạn số lượng thẻ không hợp lệ.")
    return max_copies


def _remaining_card_copies(card, owned_quantity):
    return max(0, _card_copy_limit(card) - owned_quantity)


def _choose_pack_rewards(
    pack_cards,
    pack_count,
    chooser=secrets.choice,
    rarity_chooser=secrets.randbelow,
    owned_quantities=None,
):
    if (
        not pack_cards
        or not isinstance(pack_count, int)
        or isinstance(pack_count, bool)
        or pack_count < 1
    ):
        raise ValueError("Gói bài hoặc số lượng mở không hợp lệ.")

    rarity_aliases = {
        "RARE": "R",
        "SUPER RARE": "SR",
        "ULTRA RARE": "UR",
    }
    rarity_pools = {rarity: [] for rarity in PACK_RARITY_WEIGHTS}
    remaining_by_id = {}
    for card in pack_cards:
        card_id = card.get("id")
        if not isinstance(card_id, str) or not card_id:
            raise ValueError("Lá bài trong gói thiếu mã định danh.")
        owned_quantity = (owned_quantities or {}).get(card_id, 0)
        if not isinstance(owned_quantity, int) or owned_quantity < 0:
            raise ValueError("Số lượng sở hữu thẻ không hợp lệ.")
        remaining_by_id[card_id] = max(
            0,
            _card_copy_limit(card) - owned_quantity,
        )
        rarity = str(card.get("rarity") or "").strip().upper()
        rarity = rarity_aliases.get(rarity, rarity)
        if rarity in rarity_pools:
            rarity_pools[rarity].append(card)

    if not any(rarity_pools.values()):
        raise ValueError("Gói bài chưa có lá R, SR hoặc UR để mở.")

    rewards = []
    for _ in range(pack_count):
        available_pools = {
            rarity: [
                card for card in cards
                if remaining_by_id[card["id"]] > 0
            ]
            for rarity, cards in rarity_pools.items()
        }
        available_weights = {
            rarity: weight
            for rarity, weight in PACK_RARITY_WEIGHTS.items()
            if available_pools[rarity]
        }
        total_weight = sum(available_weights.values())
        if not total_weight:
            raise ShopPackStockExhausted(
                "Gói bài đã hết số lá có thể nhận. Hãy tạo lại gói bài."
            )
        roll = rarity_chooser(total_weight)
        for rarity, weight in available_weights.items():
            if roll < weight:
                reward = chooser(available_pools[rarity])
                rewards.append(reward)
                remaining_by_id[reward["id"]] -= 1
                break
            roll -= weight
    return rewards


def _sort_main_deck_cards(entries, catalog_by_id):
    category_order = {"monster": 0, "spell": 1, "trap": 2}
    return sorted(
        entries,
        key=lambda entry: category_order.get(
            str(
                catalog_by_id.get(entry["card_id"], {}).get("category") or ""
            ).lower(),
            3,
        ),
    )


def _validate_deck_cards(
    main_cards,
    extra_cards,
    catalog,
    owned_quantities,
):
    if not isinstance(main_cards, list) or not isinstance(extra_cards, list):
        raise ValueError("Danh sách thẻ trong bộ bài không hợp lệ.")
    if len(main_cards) > DECK_MAIN_LIMIT or len(extra_cards) > DECK_EXTRA_LIMIT:
        raise ValueError("Bộ bài đã vượt quá sức chứa cho phép.")

    catalog_by_id = {str(card["id"]): card for card in catalog}
    normalized = {"main": [], "extra": []}
    for location, entries in (("main", main_cards), ("extra", extra_cards)):
        seen_ids = set()
        for entry in entries:
            if not isinstance(entry, dict):
                raise ValueError("Dữ liệu thẻ trong bộ bài không hợp lệ.")
            card_id = entry.get("card_id")
            quantity = entry.get("quantity")
            if (
                not isinstance(card_id, str)
                or not isinstance(quantity, int)
                or isinstance(quantity, bool)
                or quantity < 1
            ):
                raise ValueError("Số lượng thẻ trong bộ bài không hợp lệ.")
            if card_id in seen_ids:
                raise ValueError("Mỗi loại thẻ chỉ được gửi một dòng trong bộ bài.")
            seen_ids.add(card_id)

            card = catalog_by_id.get(card_id)
            if not card or owned_quantities.get(card_id, 0) < 1:
                raise ValueError("Bạn chưa sở hữu một hoặc nhiều thẻ trong bộ bài.")
            is_extra_card = str(card.get("category") or "").lower() == "fusion"
            if (location == "extra") != is_extra_card:
                raise ValueError("Thẻ Dung Hợp chỉ được đặt trong Extra Deck.")
            max_copies = card.get("maxCopies", 3)
            if (
                not isinstance(max_copies, int)
                or isinstance(max_copies, bool)
                or max_copies < 1
            ):
                max_copies = 3
            if quantity > min(3, max_copies):
                raise ValueError(f"Không thể sử dụng quá {min(3, max_copies)} bản sao của {card['name']}.")
            owned_quantity = owned_quantities.get(card_id, 0)
            if quantity > owned_quantity:
                raise ValueError(
                    f"Số lượng sở hữu của {card['name']} không đủ cho bộ bài."
                )
            normalized[location].append(
                {"card_id": card_id, "quantity": quantity}
            )

    normalized["main"] = _sort_main_deck_cards(normalized["main"], catalog_by_id)
    if sum(entry["quantity"] for entry in normalized["main"]) > DECK_MAIN_LIMIT:
        raise ValueError("Main Deck không được vượt quá 60 lá.")
    if sum(entry["quantity"] for entry in normalized["extra"]) > DECK_EXTRA_LIMIT:
        raise ValueError("Extra Deck không được vượt quá 20 lá.")
    return normalized


def _duel_deck_error(deck, owned_cards, deck_limits):
    if not deck or not deck.get("unlocked"):
        return "Bộ bài chưa được mở khóa."

    main_cards = deck.get("main_cards")
    extra_cards = deck.get("extra_cards")
    if not isinstance(main_cards, list) or not isinstance(extra_cards, list):
        return "Dữ liệu bộ bài không hợp lệ."
    for entry in [*main_cards, *extra_cards]:
        quantity = entry.get("quantity") if isinstance(entry, dict) else None
        if (
            not isinstance(quantity, int)
            or isinstance(quantity, bool)
            or quantity < 1
        ):
            return "Số lượng thẻ trong bộ bài không hợp lệ."

    main_limit = int(deck_limits.get("main", DECK_MAIN_LIMIT))
    extra_limit = int(deck_limits.get("extra", DECK_EXTRA_LIMIT))
    main_total = sum(
        entry.get("quantity", 0) for entry in main_cards if isinstance(entry, dict)
    )
    extra_total = sum(
        entry.get("quantity", 0) for entry in extra_cards if isinstance(entry, dict)
    )
    if main_total < DUEL_MAIN_MIN:
        return f"Main Deck cần ít nhất {DUEL_MAIN_MIN} lá (hiện có {main_total})."
    if main_total > main_limit:
        return f"Main Deck không được vượt quá {main_limit} lá."
    if extra_total > extra_limit:
        return f"Extra Deck không được vượt quá {extra_limit} lá."

    cards_by_id = {str(card["id"]): card for card in owned_cards}
    for location, entries in (("main", main_cards), ("extra", extra_cards)):
        seen_ids = set()
        for entry in entries:
            if not isinstance(entry, dict):
                return "Dữ liệu thẻ trong bộ bài không hợp lệ."
            card_id = entry.get("card_id")
            quantity = entry.get("quantity")
            if (
                not isinstance(card_id, str)
                or not isinstance(quantity, int)
                or isinstance(quantity, bool)
                or quantity < 1
            ):
                return "Số lượng thẻ trong bộ bài không hợp lệ."
            if card_id in seen_ids:
                return "Mỗi loại thẻ chỉ được xuất hiện một dòng trong bộ bài."
            seen_ids.add(card_id)

            card = cards_by_id.get(card_id)
            if not card:
                return "Bộ bài có thẻ bạn không sở hữu hoặc không còn trong danh mục."
            is_extra_card = str(card.get("category") or "").lower() == "fusion"
            if (location == "extra") != is_extra_card:
                return "Thẻ Dung Hợp chỉ được đặt trong Extra Deck."
            max_copies = card.get("maxCopies", 3)
            if (
                not isinstance(max_copies, int)
                or isinstance(max_copies, bool)
                or max_copies < 1
            ):
                max_copies = 3
            if quantity > min(3, max_copies):
                return f"Không thể sử dụng quá {min(3, max_copies)} bản sao của {card['name']}."
            if quantity > int(card.get("ownedQuantity", 0)):
                return f"Số lượng sở hữu của {card['name']} không đủ cho bộ bài."
    return ""


def _ensure_starter_deck_slot(cursor, user_id):
    """Ensure Deck 1 exists and is unlocked for every user account."""
    existing = cursor.execute(
        """
        SELECT IsUnlocked
        FROM dbo.PlayerDecks WITH (UPDLOCK, HOLDLOCK)
        WHERE UserId = ? AND DeckNumber = 1
        """,
        user_id,
    ).fetchone()
    if not existing:
        cursor.execute(
            """
            INSERT INTO dbo.PlayerDecks (UserId, DeckNumber, Name, IsUnlocked)
            VALUES (?, 1, N'Bộ Bài 1', 1)
            """,
            user_id,
        )
        return True
    if not existing.IsUnlocked:
        cursor.execute(
            """
            UPDATE dbo.PlayerDecks
            SET IsUnlocked = 1, UpdatedAtUtc = SYSUTCDATETIME()
            WHERE UserId = ? AND DeckNumber = 1
            """,
            user_id,
        )
        return True
    return False


def _deck_snapshot(cursor, user_id):
    rows = cursor.execute(
        """
        SELECT DeckNumber, Name, Notes, IsUnlocked, Version
        FROM dbo.PlayerDecks
        WHERE UserId = ?
        ORDER BY DeckNumber
        """,
        user_id,
    ).fetchall()
    stored_decks = {
        int(row.DeckNumber): {
            "number": int(row.DeckNumber),
            "name": row.Name,
            "notes": row.Notes or "",
            "unlocked": bool(row.IsUnlocked),
            "version": int(row.Version),
            "main_cards": [],
            "extra_cards": [],
        }
        for row in rows
    }
    selected_deck = cursor.execute(
        """
        SELECT SelectedDeckNumber
        FROM dbo.PlayerDuelPreferences
        WHERE UserId = ?
        """,
        user_id,
    ).fetchone()
    deck_quantities = {}
    for row in cursor.execute(
        """
        SELECT DeckNumber, Location, CardId, Quantity, SortOrder
        FROM dbo.PlayerDeckCards
        WHERE UserId = ?
        ORDER BY DeckNumber, Location, SortOrder, CardId
        """,
        user_id,
    ).fetchall():
        deck = stored_decks.get(int(row.DeckNumber))
        if deck:
            card_id = str(row.CardId)
            deck_quantities[card_id] = (
                deck_quantities.get(card_id, 0) + int(row.Quantity)
            )
            deck[f"{row.Location}_cards"].append({
                "card_id": card_id,
                "quantity": int(row.Quantity),
            })

    owned_quantities = {
        row.CardId: int(row.Quantity)
        for row in cursor.execute(
            "SELECT CardId, Quantity FROM dbo.PlayerCards WHERE UserId = ?",
            user_id,
        ).fetchall()
    }
    viewed_cards = {
        row.CardId
        for row in cursor.execute(
            """
            SELECT CardId FROM dbo.PlayerNewCards
            WHERE UserId = ? AND IsViewed = 1
            """,
            user_id,
        ).fetchall()
    }
    new_cards = set(owned_quantities) - viewed_cards
    catalog = _load_card_catalog()
    catalog_by_id = {str(card["id"]): card for card in catalog}
    for deck in stored_decks.values():
        deck["main_cards"] = _sort_main_deck_cards(
            deck["main_cards"], catalog_by_id
        )
    filter_options = _deck_filter_options(catalog)
    cards = [
        {
            **card,
            "ownedQuantity": owned_quantities.get(str(card["id"]), 0),
            "deckQuantity": deck_quantities.get(str(card["id"]), 0),
            "availableQuantity": _available_card_quantity(
                owned_quantities.get(str(card["id"]), 0),
                deck_quantities.get(str(card["id"]), 0),
            ),
            "isNew": str(card["id"]) in new_cards,
        }
        for card in catalog
        if owned_quantities.get(str(card["id"]), 0) > 0
    ]
    decks = []
    for deck_number in range(1, DECK_COUNT + 1):
        deck = stored_decks.get(deck_number)
        unlocked = bool(deck and deck["unlocked"])
        decks.append({
            "number": deck_number,
            "name": deck["name"] if deck else f"Bộ Bài {deck_number}",
            "notes": deck["notes"] if deck else "",
            "unlocked": unlocked,
            "version": deck["version"] if deck else None,
            "main_cards": deck["main_cards"] if deck else [],
            "extra_cards": deck["extra_cards"] if deck else [],
            "unlock_gems": DECK_UNLOCK_PRICES.get(deck_number),
        })
    deck_limits = {"main": DECK_MAIN_LIMIT, "extra": DECK_EXTRA_LIMIT}
    for deck in decks:
        deck["duel_error"] = _duel_deck_error(deck, cards, deck_limits)
    wallet = cursor.execute(
        "SELECT Gold, Gems FROM dbo.Users WHERE Id = ?",
        user_id,
    ).fetchone()
    return {
        "cards": cards,
        "filter_options": filter_options,
        "decks": decks,
        "selected_deck_number": (
            int(selected_deck.SelectedDeckNumber) if selected_deck else None
        ),
        "new_cards_count": len(new_cards),
        "deck_limits": deck_limits,
        "wallet": {
            "gold": int(wallet.Gold),
            "gems": int(wallet.Gems),
        },
    }


def _expand_duel_deck(entries, cards_by_id):
    expanded = []
    for entry in entries:
        card = cards_by_id.get(entry["card_id"])
        if not card:
            raise DuelRuleError("Bộ bài chứa lá không còn trong danh mục.")
        expanded.extend(deepcopy(card) for _ in range(entry["quantity"]))
    return expanded


def _build_duel_ai_deck(catalog):
    category_limits = {"monster": 32, "spell": 17, "trap": 11}
    target_total = sum(category_limits.values())
    catalog_by_id = {}
    for card in catalog:
        card_id = card.get("id")
        category = str(card.get("category") or "").lower()
        max_copies = card.get("maxCopies", 3)
        if (
            category not in category_limits
            or not isinstance(card_id, str)
            or not card_id
            or not isinstance(max_copies, int)
            or isinstance(max_copies, bool)
            or max_copies < 1
            or card_id in catalog_by_id
        ):
            continue
        catalog_by_id[card_id] = card

    registry = build_effect_registry()
    archetypes = (
        {
            "monsters": (
                "m-dark-magician",
                "m-dark-magician-girl",
                "m-skilled-dark-magician",
            ),
            "spells": (
                "s-dark-magic-curtain",
                "s-thousand-knives",
                "s-dark-magic-attack",
                "s-sages-stone",
                "s-dark-burning-attack",
                "s-dark-burning-magic",
                "s-bond-between-teacher-and-student",
            ),
        },
        {
            "monsters": (
                "m-blue-eyes-white-dragon",
                "m-kaibaman",
                "m-lord-of-d",
                "m-the-white-stone-of-ancients",
                "m-maiden-with-eyes-of-blue",
            ),
            "spells": (
                "s-the-flute-of-summoning-dragon",
                "s-return-of-the-dragon-lords",
                "s-burst-stream-of-destruction",
                "s-the-melody-of-awakening-dragon",
            ),
        },
    )
    available_archetypes = [
        archetype
        for archetype in archetypes
        if all(
            card_id in catalog_by_id
            and catalog_by_id[card_id].get("category") == "monster"
            for card_id in archetype["monsters"]
        )
        and all(
            card_id in catalog_by_id
            and catalog_by_id[card_id].get("category") == "spell"
            and registry.has_card_effect(card_id)
            for card_id in archetype["spells"]
        )
    ]
    archetype = secrets.choice(available_archetypes) if available_archetypes else None

    deck_by_category = {category: [] for category in category_limits}
    copy_counts = {}

    def add_card(card_id, *, allow_duplicate=False):
        card = catalog_by_id.get(card_id)
        if (
            not card
            or len(deck_by_category[card["category"]])
            >= category_limits[card["category"]]
        ):
            return False
        current_copies = copy_counts.get(card_id, 0)
        max_copies = int(card.get("maxCopies", 3) or 3)
        if not allow_duplicate and current_copies >= 1:
            return False
        if current_copies >= max_copies:
            return False
        deck_by_category[card["category"]].append(deepcopy(card))
        copy_counts[card_id] = current_copies + 1
        return True

    if archetype:
        for card_id in archetype["monsters"] + archetype["spells"]:
            add_card(card_id)
    add_card("m-the-tricky")

    def number(card, key):
        try:
            return int(card.get(key) or 0)
        except (TypeError, ValueError):
            return 0

    theme_races = {
        str(catalog_by_id[card_id].get("race") or "").casefold()
        for card_id in archetype["monsters"]
    } if archetype else set()
    special_summon_bosses = {
        "m-black-luster-soldier-envoy-of-the-beginning",
        "m-chaos-emperor-dragon-envoy-of-the-end",
        "m-chaos-dragon-levianeer",
    }
    playable_high_level_monsters = special_summon_bosses | {
        card_id
        for card_id in (archetype["monsters"] if archetype else ())
        if number(catalog_by_id[card_id], "level") >= 7
    }

    def monster_score(card):
        level = number(card, "level")
        atk = number(card, "atk")
        defense = number(card, "def")
        score = atk + min(max(defense, 0), 3000) * 0.25
        if level <= 4:
            score += 750
        elif level == 5:
            score += 100
        elif level == 6:
            score -= 250
        elif level == 7:
            score -= 350
        else:
            score -= 800
        if registry.has_card_effect(card["id"]):
            score += 180
        if card["id"] in special_summon_bosses:
            score += 700
        if (
            theme_races
            and str(card.get("race") or "").casefold() in theme_races
        ):
            score += 150
        return score

    monsters = sorted(
        (
            card
            for card in catalog_by_id.values()
            if card["category"] == "monster"
            and card["id"] not in copy_counts
            and 1 <= number(card, "level") <= 12
            and (
                number(card, "level") <= 6
                or card["id"] in playable_high_level_monsters
            )
        ),
        key=lambda card: (-monster_score(card), card["id"]),
    )
    special_boss_count = 0
    tribute_monster_count = 0
    for card in monsters:
        if len(deck_by_category["monster"]) >= category_limits["monster"]:
            break
        if card["id"] in special_summon_bosses:
            if special_boss_count >= 2:
                continue
            special_boss_count += 1
        elif (
            number(card, "level") in {5, 6}
            and card["id"] not in (archetype["monsters"] if archetype else ())
        ):
            if tribute_monster_count >= 4:
                continue
            tribute_monster_count += 1
        add_card(card["id"])

    # Nếu chưa đủ số quái thú mục tiêu, bổ sung thêm bản sao hợp lệ (tối đa theo maxCopies).
    if len(deck_by_category["monster"]) < category_limits["monster"]:
        monster_pool = sorted(
            (
                card
                for card in catalog_by_id.values()
                if card["category"] == "monster"
                and 1 <= number(card, "level") <= 6
            ),
            key=lambda card: (-monster_score(card), card["id"]),
        )
        while len(deck_by_category["monster"]) < category_limits["monster"]:
            added_any = False
            for card in monster_pool:
                if len(deck_by_category["monster"]) >= category_limits["monster"]:
                    break
                if add_card(card["id"], allow_duplicate=True):
                    added_any = True
            if not added_any:
                break

    spell_priorities = (
        "s-pot-of-greed",
        "s-raigeki",
        "s-monster-reborn",
        "s-change-of-heart",
        "s-mystical-space-typhoon",
        "s-lightning-storm",
        "s-brain-control",
        "s-soul-taker",
        "s-swords-of-revealing-light",
        "s-shrink",
        "s-heavy-storm",
        "s-divine-shield",
        "s-cost-down",
    )
    for card_id in spell_priorities:
        if registry.has_card_effect(card_id):
            add_card(card_id)
    remaining_spells = sorted(
        (
            card
            for card in catalog_by_id.values()
            if card["category"] == "spell"
            and card["id"] not in copy_counts
            and registry.has_card_effect(card["id"])
        ),
        key=lambda card: card["id"],
    )
    for card in remaining_spells:
        if len(deck_by_category["spell"]) >= category_limits["spell"]:
            break
        add_card(card["id"])
    while len(deck_by_category["spell"]) < category_limits["spell"]:
        added_any = False
        for card_id in spell_priorities + tuple(c["id"] for c in remaining_spells):
            if len(deck_by_category["spell"]) >= category_limits["spell"]:
                break
            if registry.has_card_effect(card_id) and add_card(card_id, allow_duplicate=True):
                added_any = True
        if not added_any:
            break

    trap_priorities = (
        "t-mirror-force",
        "t-magic-cylinder",
        "t-trap-hole",
        "t-waboku",
        "t-compulsory-evacuation-device",
        "t-negate-attack",
        "t-trap-jammer",
        "t-magic-jammer",
        "t-call-of-the-haunted",
        "t-scrap-iron-scarecrow",
    )
    for card_id in trap_priorities:
        if registry.has_card_effect(card_id):
            add_card(card_id)
    remaining_traps = sorted(
        (
            card
            for card in catalog_by_id.values()
            if card["category"] == "trap"
            and card["id"] not in copy_counts
            and registry.has_card_effect(card["id"])
        ),
        key=lambda card: card["id"],
    )
    for card in remaining_traps:
        if len(deck_by_category["trap"]) >= category_limits["trap"]:
            break
        add_card(card["id"])
    while len(deck_by_category["trap"]) < category_limits["trap"]:
        added_any = False
        for card_id in trap_priorities + tuple(c["id"] for c in remaining_traps):
            if len(deck_by_category["trap"]) >= category_limits["trap"]:
                break
            if registry.has_card_effect(card_id) and add_card(card_id, allow_duplicate=True):
                added_any = True
        if not added_any:
            break

    deck = [
        card
        for category in ("monster", "spell", "trap")
        for card in deck_by_category[category]
    ]
    if len(deck) != target_total:
        raise DuelRuleError("Danh mục bài không đủ lá hợp lệ để tạo bộ bài AI.")
    return deck


def _public_duel_card(state, card, viewer):
    found_card = find_card(state, card["instance_id"])
    public_zone = found_card[1] if found_card else None
    public_zones = {"graveyard", "banished"}
    controller = (
        found_card[0]
        if found_card
        else card.get("controller", card.get("owner"))
    )
    if (
        card.get("face_down", False)
        and controller != viewer
        and public_zone not in public_zones
    ):
        return {
            "instance_id": card["instance_id"],
            "owner": card["owner"],
            "controller": card["controller"],
            "face_down": True,
            "position": card.get("position"),
        }
    public_card = deepcopy(card)
    if (
        card.get("card_id") == "m-blue-eyes-alternative-white-dragon"
        and public_zone in {"monster_zone", "graveyard"}
        and not card.get("face_down", False)
    ):
        public_card["name"] = "Rồng Trắng Mắt Xanh"
    if (
        card.get("category") in {"monster", "fusion"}
        and public_zone == "monster_zone"
    ):
        stats = current_stats(state, card["instance_id"])
        public_card["current_atk"] = stats["atk"]
        public_card["current_def"] = stats["def"]
    else:
        public_card.pop("current_atk", None)
        public_card.pop("current_def", None)
    if (
        not card.get("face_down", False)
        and isinstance(card.get("clone_dragon_original_values"), dict)
    ):
        orig_vals = card["clone_dragon_original_values"].get("values") or {}
        public_card["clone_dragon_copied"] = True
        public_card["clone_dragon_original"] = {
            "id": orig_vals.get("card_id") or "m-clone-dragon",
            "name": orig_vals.get("name") or "Rồng Vô Tính",
            "image": orig_vals.get("image"),
            "level": orig_vals.get("level", 4),
            "attribute": orig_vals.get("attribute", "LIGHT"),
            "race": orig_vals.get("race", "Rồng"),
            "rarity": orig_vals.get("rarity", "UR"),
            "monsterType": orig_vals.get("monster_type", "Hiệu quả"),
            "keyword": orig_vals.get("keyword", "Rồng"),
            "description": orig_vals.get("description", ""),
            "atk": orig_vals.get("atk", 0),
            "def": orig_vals.get("def", 0),
        }
    if (
        card.get("controller") == viewer
        and not card.get("face_down", False)
        and card.get("clone_dragon_original_values")
        and not is_equipped_with_nibelungs_ring(state, card["instance_id"])
    ):
        public_card["copy_effect_options"] = (
            _duel_action_engine.effect_engine.copied_monster_effect_options(
                state,
                player=viewer,
                source_instance_id=card["instance_id"],
            )
        )
    if (
        card.get("owner") == viewer
        and card.get("card_id")
        == "m-black-luster-soldier-envoy-of-the-beginning"
        and card.get("category") == "monster"
        and (
            find_card(state, card["instance_id"])
            and find_card(state, card["instance_id"])[1] == "hand"
        )
    ):
        light_cards = [
            grave_card
            for grave_card in state["players"][viewer]["graveyard"]
            if grave_card.get("category") in {"monster", "fusion"}
            and str(grave_card.get("attribute") or "").upper() == "LIGHT"
        ]
        dark_cards = [
            grave_card
            for grave_card in state["players"][viewer]["graveyard"]
            if grave_card.get("category") in {"monster", "fusion"}
            and str(grave_card.get("attribute") or "").upper() == "DARK"
        ]
        public_card["special_summon_options"] = [
            {
                "action": "special_summon_black_luster_soldier",
                "source_instance_id": card["instance_id"],
                "tribute_instance_ids": [light["instance_id"], dark["instance_id"]],
            }
            for light in light_cards
            for dark in dark_cards
            if light["instance_id"] != dark["instance_id"]
            and any(
                zone is None
                for zone in state["players"][viewer]["monster_zone"]
            )
        ]
    found_card = find_card(state, card["instance_id"])
    opposing_side = "ai" if viewer == "player" else "player"
    opponent_monster_ids = [
        monster["instance_id"]
        for monster in state["players"][opposing_side]["monster_zone"]
        if monster
    ]
    if (
        found_card
        and found_card[1] == "monster_zone"
        and found_card[0] == viewer
        and state.get("turn_player") == viewer
        and card.get("card_id")
        == "m-black-luster-soldier-envoy-of-the-beginning"
        and not card.get("face_down", False)
        and not card.get("monster_effects_negated", False)
        and state.get("chain", {}).get("status") == "closed"
        and state.get("phase") in {"main1", "main2"}
        and state.get("effect_uses", {}).get(
            f"{viewer}:{card['instance_id']}:black-luster-choice"
        ) != state["turn"]
        and card["instance_id"] not in state.get("attacked", {}).get(viewer, [])
        and opponent_monster_ids
        and not is_equipped_with_nibelungs_ring(state, card["instance_id"])
    ):
        public_card["effect_options"] = [
            {
                "effect_id": "banish_monster",
                "requires_target": True,
                "valid_target_instance_ids": opponent_monster_ids,
            }
        ]
    elif (
        found_card
        and found_card[1] == "monster_zone"
        and found_card[0] == viewer
        and state.get("turn_player") == viewer
        and card.get("card_id") == "m-blue-eyes-alternative-white-dragon"
        and not card.get("face_down", False)
        and not card.get("monster_effects_negated", False)
        and state.get("chain", {}).get("status") == "closed"
        and state.get("phase") in {"main1", "main2"}
        and state.get("effect_uses", {}).get(
            f"{card['instance_id']}:m-blue-eyes-alternative-white-dragon"
        ) != state["turn"]
        and card["instance_id"] not in state.get("attacked", {}).get(viewer, [])
        and opponent_monster_ids
        and not is_equipped_with_nibelungs_ring(state, card["instance_id"])
    ):
        public_card["effect_options"] = [
            {
                "effect_id": "activate",
                "requires_target": True,
                "valid_target_instance_ids": opponent_monster_ids,
            }
        ]
    elif (
        found_card
        and found_card[1] == "monster_zone"
        and found_card[0] == viewer
        and state.get("turn_player") == viewer
        and card.get("card_id") == "m-blue-flame-swordsman"
        and not card.get("face_down", False)
        and not card.get("monster_effects_negated", False)
        and state.get("chain", {}).get("status") == "closed"
        and state.get("phase") == "battle"
        and state.get("effect_uses", {}).get(
            f"{viewer}:m-blue-flame-swordsman:{card['instance_id']}"
        ) != state.get("turn")
        and current_stats(state, card["instance_id"])["atk"] >= 600
        and any(
            m
            and not m.get("face_down", False)
            and m.get("instance_id") != card["instance_id"]
            for m in state["players"][viewer]["monster_zone"]
        )
        and not is_equipped_with_nibelungs_ring(state, card["instance_id"])
    ):
        public_card["effect_options"] = [
            {
                "effect_id": "activate",
                "requires_target": False,
            }
        ]
    return public_card


def _public_duel_state(
    state,
    player_name=None,
    selected_character_id=None,
    *,
    viewer_side="player",
    opponent_name=None,
    opponent_character_id=None,
    selected_avatar_id=None,
    opponent_avatar_id=None,
):
    if viewer_side not in {"player", "ai"}:
        viewer_side = "player"
    is_pvp = state.get("mode", "ai") == "pvp"
    players = {}
    for side in ("player", "ai"):
        zones = state["players"][side]
        is_viewer = side == viewer_side
        players[side] = {
            "player_name": (
                player_name
                if is_viewer
                else (opponent_name or ("Đối thủ" if is_pvp else "Đối thủ AI"))
            ),
            "selected_character_id": (
                selected_character_id if is_viewer else opponent_character_id
            ),
            "selected_avatar_id": (
                selected_avatar_id if is_viewer else opponent_avatar_id
            ),
            "lp": zones["lp"],
            "deck_count": len(zones["deck"]),
            "extra_deck_count": len(zones["extra_deck"]),
            "hand_count": len(zones["hand"]),
            "hand": (
                [_public_duel_card(state, card, viewer_side) for card in zones["hand"]]
                if is_viewer
                else []
            ),
            "monster_zone": [
                _public_duel_card(state, card, viewer_side) if card else None
                for card in zones["monster_zone"]
            ],
            "spell_trap_zone": [
                _public_duel_card(state, card, viewer_side) if card else None
                for card in zones["spell_trap_zone"]
            ],
            "field_zone": [
                _public_duel_card(state, card, viewer_side) if card else None
                for card in zones.get("field_zone", [None])
            ],
            "graveyard": [
                _public_duel_card(state, card, viewer_side) for card in zones["graveyard"]
            ],
            "banished": [
                _public_duel_card(state, card, viewer_side) for card in zones["banished"]
            ],
        }
    chain = deepcopy(state["chain"])
    raw_response_options = (
        _duel_action_engine.chain_response_options(state, viewer_side)
        if (
            chain.get("status") == "open"
            and chain.get("priority_player") == viewer_side
            and (
                (chain.get("links") and chain["links"][-1].get("player") != viewer_side)
                or (not chain.get("links") and state.get("pending_battle"))
            )
        )
        else []
    )
    chain["response_options"] = filter_chain_response_options_for_player(
        state, viewer_side, raw_response_options
    )
    raw_pending_decision = state.get("pending_decision")
    waiting_for_opponent_decision = None
    if (
        isinstance(raw_pending_decision, dict)
        and raw_pending_decision.get("player") not in {None, viewer_side}
    ):
        pending_decision = None
        waiting_for_opponent_decision = {
            "player": raw_pending_decision.get("player"),
            "type": raw_pending_decision.get("type"),
        }
    else:
        pending_decision = deepcopy(raw_pending_decision)
    if isinstance(pending_decision, dict) and isinstance(
        pending_decision.get("eligible_cards"), list
    ):
        enriched_cards = []
        for entry in pending_decision["eligible_cards"]:
            instance_id = entry.get("instance_id") if isinstance(entry, dict) else None
            found = find_card(state, instance_id) if isinstance(instance_id, str) else None
            if found and (found[0] == viewer_side or not found[3].get("face_down", False)):
                enriched_cards.append({**deepcopy(found[3]), **entry})
            else:
                enriched_cards.append(entry)
        pending_decision["eligible_cards"] = enriched_cards

    return {
        "match_id": state["match_id"],
        "mode": state.get("mode", "ai"),
        "viewer_side": viewer_side,
        "version": int(state.get("version", 1)),
        "turn": state["turn"],
        "turn_player": state["turn_player"],
        "first_player": state["first_player"],
        "phase": state["phase"],
        "drawn_this_turn": state["drawn_this_turn"],
        "normal_summon_used": deepcopy(state["normal_summon_used"]),
        "summoned_monster_this_turn": {
            side: (state.get("summoned_monster_turn", {}).get(side) == state["turn"])
            for side in ("player", "ai")
        },
        "flute_dragon_summons_remaining": {
            side: (
                int(state.get("flute_dragon_summons", {}).get(side, {}).get("remaining", 0))
                if state.get("flute_dragon_summons", {}).get(side, {}).get("turn") == state["turn"]
                else 0
            )
            for side in ("player", "ai")
        },
        "players": players,
        "chain": chain,
        "stat_modifiers": deepcopy(state["stat_modifiers"]),
        "battle_destruction_protection": {
            side: turn == state["turn"]
            for side, turn in state.get("battle_destruction_protection", {}).items()
        },
        "pending_decision": pending_decision,
        "waiting_for_opponent_decision": waiting_for_opponent_decision,
        "white_stone_effect_used": state.get("effect_uses", {}).get(
            f"{viewer_side}:m-the-white-stone-of-ancients"
        ) == state["turn"],
        "maiden_effect_used": state.get("effect_uses", {}).get(
            f"{viewer_side}:m-maiden-with-eyes-of-blue"
        ) == state["turn"],
        "pending_battle": deepcopy(state.get("pending_battle")),
        "last_dice_roll": deepcopy(state.get("last_dice_roll")),
        "last_coin_toss": deepcopy(state.get("last_coin_toss")),
        "last_resolved_chain": deepcopy(state.get("last_resolved_chain")),
        "last_slifer_triggers": [
            {
                **{key: value for key, value in entry.items() if key != "monster"},
                "monster": {
                    **_public_duel_card(state, entry["monster"], viewer_side),
                    "current_atk": entry.get("pre_atk"),
                    "current_def": entry.get("pre_def"),
                }
                if entry.get("monster")
                else None,
            }
            for entry in state.get("last_slifer_triggers", [])
        ],
        "last_cyber_jar_events": [
            {
                "seq": entry.get("seq"),
                "player": entry.get("player"),
                "drawn_counts": deepcopy(entry.get("drawn_counts", {})),
                "summons": [
                    {
                        "player": summon.get("player"),
                        "zone_index": summon.get("zone_index"),
                        "instance_id": summon.get("instance_id"),
                        "card": _public_duel_card(state, summon["card"], viewer_side)
                        if summon.get("card")
                        else None,
                    }
                    for summon in entry.get("summons", [])
                ],
            }
            for entry in state.get("last_cyber_jar_events", [])
        ],
        "last_catapult_fireballs": deepcopy(state.get("last_catapult_fireballs", [])),
        "last_clone_dragon_copy_events": deepcopy(state.get("last_clone_dragon_copy_events", [])),
        "last_burst_stream_events": deepcopy(state.get("last_burst_stream_events", [])),
        "last_giant_germ_events": deepcopy(state.get("last_giant_germ_events", [])),
        "last_kunai_chain_events": deepcopy(state.get("last_kunai_chain_events", [])),
        "last_grave_reveal_events": [
            {
                "seq": entry.get("seq"),
                "player": entry.get("player"),
                "instance_id": entry.get("instance_id"),
                "card_id": entry.get("card_id"),
                "was_face_down": bool(entry.get("was_face_down")),
                "operation": entry.get("operation"),
                "card": _public_duel_card(
                    state,
                    {**entry["card"], "face_down": False},
                    viewer_side,
                )
                if entry.get("card")
                else None,
            }
            for entry in state.get("last_grave_reveal_events", [])
        ],
        "last_mirror_spell_events": [
            {
                "seq": entry.get("seq"),
                "player": entry.get("player"),
                "trap_instance_id": entry.get("trap_instance_id"),
                "spell_instance_id": entry.get("spell_instance_id"),
                "zone_kind": entry.get("zone_kind"),
                "zone_index": entry.get("zone_index"),
                "stays_on_field": bool(entry.get("stays_on_field")),
                "spell_card": _public_duel_card(
                    state,
                    {**entry["spell_card"], "face_down": False},
                    viewer_side,
                )
                if entry.get("spell_card")
                else None,
            }
            for entry in state.get("last_mirror_spell_events", [])
        ],
        "last_scarecrow_events": [
            {
                "seq": entry.get("seq"),
                "trap_player": entry.get("trap_player"),
                "trap_zone_index": entry.get("trap_zone_index"),
                "trap_instance_id": entry.get("trap_instance_id"),
                "trap_card_id": entry.get("trap_card_id"),
                "trap_card": _public_duel_card(
                    state,
                    {
                        **find_card(state, entry["trap_instance_id"])[3],
                        "face_down": False,
                    },
                    viewer_side,
                )
                if entry.get("trap_instance_id")
                and find_card(state, entry["trap_instance_id"])
                else None,
                "attacker_player": entry.get("attacker_player"),
                "attacker_instance_id": entry.get("attacker_instance_id"),
                "defender_instance_id": entry.get("defender_instance_id"),
            }
            for entry in state.get("last_scarecrow_events", [])
        ],
        "kuriboh_life_shield": deepcopy(
            state.get("kuriboh_life_shield", {"player": 0, "ai": 0})
        ),
        "last_kuriboh_life_shield_events": deepcopy(
            state.get("last_kuriboh_life_shield_events", [])
        ),
        "last_life_shield_break_events": deepcopy(
            state.get("last_life_shield_break_events", [])
        ),
        "last_spell_counter_events": [
            {
                **{key: value for key, value in entry.items() if key != "summoned_card"},
                "summoned_card": _public_duel_card(
                    state, entry["summoned_card"], viewer_side
                )
                if entry.get("summoned_card")
                else None,
            }
            for entry in state.get("last_spell_counter_events", [])
        ],
        "last_reborn_events": [
            {
                **{key: value for key, value in entry.items() if key != "card"},
                "card": _public_duel_card(state, entry["card"], viewer_side)
                if entry.get("card")
                else None,
            }
            for entry in state.get("last_reborn_events", [])
        ],
        "last_mobius_triggers": deepcopy(state.get("last_mobius_triggers", [])),
        "last_black_luster_triggers": deepcopy(
            state.get("last_black_luster_triggers", [])
        ),
        "last_hand_reveal_events": [
            {
                **{key: value for key, value in entry.items() if key != "card"},
                "card": _public_duel_card(
                    state,
                    {**entry["card"], "face_down": False},
                    viewer=viewer_side,
                )
                if isinstance(entry.get("card"), dict)
                else None,
            }
            for entry in state.get("last_hand_reveal_events", [])
        ],
        "last_chaos_emperor_triggers": deepcopy(
            state.get("last_chaos_emperor_triggers", [])
        ),
        "last_ring_of_defense_events": [
            {
                **{key: value for key, value in entry.items() if key != "card"},
                "card": _public_duel_card(
                    state,
                    {**entry["card"], "face_down": False},
                    viewer_side,
                )
                if entry.get("card")
                else None,
            }
            for entry in state.get("last_ring_of_defense_events", [])
        ],
        "last_lacooda_events": deepcopy(state.get("last_lacooda_events", [])),
        "last_nibelung_draw_events": [
            {
                "seq": entry.get("seq"),
                "player": entry.get("player"),
                "drawn_count": entry.get("drawn_count"),
                "discarded_instance_id": entry.get("discarded_instance_id"),
                "discarded_card": _public_duel_card(
                    state, entry["discarded_card"], viewer_side
                )
                if entry.get("discarded_card")
                else None,
            }
            for entry in state.get("last_nibelung_draw_events", [])
        ],
        "dangerous_machine_seq": int(state.get("dangerous_machine_seq") or 0),
        "last_dangerous_machine_events": [
            {
                "seq": entry.get("seq"),
                "player": entry.get("player"),
                "source_instance_id": entry.get("source_instance_id"),
                "zone_index": entry.get("zone_index"),
                "roll": entry.get("roll"),
                "outcome": entry.get("outcome"),
                "affected_instance_ids": list(entry.get("affected_instance_ids") or []),
                "affected_zone_kind": entry.get("affected_zone_kind"),
                "affected_zone_index": entry.get("affected_zone_index"),
            }
            for entry in state.get("last_dangerous_machine_events", [])
        ],
        "solid_dragon_negate_seq": int(state.get("solid_dragon_negate_seq") or 0),
        "last_solid_dragon_negate_events": [
            {
                "seq": entry.get("seq"),
                "player": entry.get("player"),
                "source_instance_id": entry.get("source_instance_id"),
                "source_zone_index": entry.get("source_zone_index"),
                "auto_triggered": bool(entry.get("auto_triggered", False)),
                "target_player": entry.get("target_player"),
                "target_instance_id": entry.get("target_instance_id"),
                "target_zone_index": entry.get("target_zone_index"),
            }
            for entry in state.get("last_solid_dragon_negate_events", [])
        ],
        "solid_dragon_return_seq": int(state.get("solid_dragon_return_seq") or 0),
        "last_solid_dragon_return_events": [
            {
                "seq": entry.get("seq"),
                "player": entry.get("player"),
                "source_instance_id": entry.get("source_instance_id"),
                "source_zone_index": entry.get("source_zone_index"),
                "after_destruction": bool(entry.get("after_destruction", False)),
                "card": _public_duel_card(state, entry["card"], viewer_side)
                if entry.get("card")
                else None,
            }
            for entry in state.get("last_solid_dragon_return_events", [])
        ],
        "standby_lp_seq": int(state.get("standby_lp_seq") or 0),
        "last_standby_lp_events": deepcopy(state.get("last_standby_lp_events", [])),
        "ryko_auto_seq": int(state.get("ryko_auto_seq") or 0),
        "last_ryko_auto_events": [
            {
                "seq": entry.get("seq"),
                "player": entry.get("player"),
                "source_instance_id": entry.get("source_instance_id"),
                "source_zone_index": entry.get("source_zone_index"),
                "target_player": entry.get("target_player"),
                "target_zone": entry.get("target_zone"),
                "target_zone_index": entry.get("target_zone_index"),
                "target_instance_id": entry.get("target_instance_id"),
                "destroyed_card": _public_duel_card(
                    state, entry["destroyed_card"], viewer_side
                )
                if entry.get("destroyed_card")
                else None,
            }
            for entry in state.get("last_ryko_auto_events", [])
        ],
        "thousand_knives_seq": int(state.get("thousand_knives_seq") or 0),
        "last_thousand_knives_events": [
            {
                "seq": entry.get("seq"),
                "player": entry.get("player"),
                "source_instance_id": entry.get("source_instance_id"),
                "target_player": entry.get("target_player"),
                "target_zone_index": entry.get("target_zone_index"),
                "target_instance_id": entry.get("target_instance_id"),
                "destroyed_card": _public_duel_card(
                    state, entry["destroyed_card"], viewer_side
                )
                if entry.get("destroyed_card")
                else None,
            }
            for entry in state.get("last_thousand_knives_events", [])
        ],
        "dark_burning_magic_seq": int(state.get("dark_burning_magic_seq") or 0),
        "last_dark_burning_magic_events": deepcopy(
            state.get("last_dark_burning_magic_events", [])
        ),
        "robbin_goblin_seq": int(state.get("robbin_goblin_seq") or 0),
        "last_robbin_goblin_events": [
            {
                "seq": entry.get("seq"),
                "player": entry.get("player"),
                "target_player": entry.get("target_player"),
                "trap_instance_id": entry.get("trap_instance_id"),
                "discarded_card": _public_duel_card(
                    state, entry["discarded_card"], viewer_side
                )
                if entry.get("discarded_card")
                else None,
            }
            for entry in state.get("last_robbin_goblin_events", [])
        ],
        "diffusion_seq": int(state.get("diffusion_seq") or 0),
        "last_diffusion_events": deepcopy(state.get("last_diffusion_events", [])),
        "attacked": deepcopy(state.get("attacked", {"player": [], "ai": []})),
        "over": state["over"],
        "winner": state["winner"],
        "exodia_winner": state.get("exodia_winner"),
        "abandon_by": state.get("abandon_by"),
    }


@app.get("/")
def home():
    if _current_user():
        page = unquote(str(request.cookies.get("yugioh_page") or "")).strip()
        if page == "/start" or page.startswith("/start.html") or page.startswith("/react-start.html"):
            return _serve_page("react-start.html")
        if page.startswith("/index.html"):
            return _serve_page("index.html")
        if page.startswith("/duel.html"):
            return _serve_page("duel.html")
    response = _serve_page("react.html")
    if request.cookies.get("yugioh_page"):
        response.delete_cookie("yugioh_page", path="/")
    return response


def _serve_page(react_page):
    if not (REACT_BUILD_DIR / react_page).is_file():
        app.logger.error(
            "React production page %s is missing. Build it with npm --prefix frontend run build.",
            react_page,
        )
        return Response(
            "React production build is missing. Run npm --prefix frontend run build.",
            status=503,
            mimetype="text/plain",
        )
    response = send_from_directory(REACT_BUILD_DIR, react_page, max_age=0)
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    response.headers["Pragma"] = "no-cache"
    return response


@app.get("/login")
@app.get("/login.html")
@app.get("/react.html")
def login_page():
    return home()


@app.get("/start")
def start_page():
    if not _current_user():
        return redirect(url_for("home"))
    return _serve_page("react-start.html")


@app.get("/start.html")
@app.get("/react-start.html")
def start_html():
    return start_page()


@app.get("/index.html")
def game():
    if not _current_user():
        return redirect(url_for("home"))
    return _serve_page("index.html")


@app.get("/duel.html")
def duel():
    if not _current_user():
        return redirect(url_for("home"))
    return _serve_page("duel.html")


@app.get("/api/cards")
def api_cards():
    if not _current_user():
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    try:
        return jsonify(_load_card_data())
    except (OSError, json.JSONDecodeError, ValueError) as error:
        app.logger.error("Could not load card catalog: %s", error)
        return jsonify(error="Không thể tải dữ liệu bài."), 500


def _load_selected_duel_deck(cursor, user_id, required_deck_number=None):
    snapshot = _deck_snapshot(cursor, user_id)
    target_deck_number = (
        required_deck_number
        if required_deck_number is not None
        else snapshot["selected_deck_number"]
    )
    if (
        not isinstance(target_deck_number, int)
        or isinstance(target_deck_number, bool)
        or not 1 <= target_deck_number <= DECK_COUNT
    ):
        raise DuelRuleError("Hãy chọn một bộ bài hợp lệ trước khi bắt đầu Duel.")
    if required_deck_number is not None and snapshot["selected_deck_number"] != required_deck_number:
        return None, snapshot, "Bộ bài đã chọn thay đổi. Hãy xác nhận lại bộ bài."
    deck = next(
        (item for item in snapshot["decks"] if item["number"] == target_deck_number),
        None,
    )
    if not deck or not deck["unlocked"]:
        return None, snapshot, "Bộ bài chưa được mở khóa."
    if deck["duel_error"]:
        return None, snapshot, deck["duel_error"]
    return deck, snapshot, None


def _build_match_user_profile(name, character_id, avatar_id=None):
    return {
        "player_name": name,
        "selected_character_id": character_id,
        "selected_avatar_id": avatar_id,
    }


def _resolve_match_for_user(user_id, match_id=None):
    if isinstance(match_id, str) and match_id:
        record = _duel_matches.get(match_id)
        if record and user_id in record.get("seats", {}):
            return record, record["seats"][user_id]
    session_record = _duel_sessions.get(user_id)
    if session_record and (not match_id or session_record["state"]["match_id"] == match_id):
        return session_record, session_record.get("seats", {}).get(user_id, "player")
    return None, None


def _reset_pvp_turn_timer(record, now_utc=None):
    if record.get("mode") != "pvp":
        return
    now_utc = now_utc or datetime.now(timezone.utc)
    state = record.get("state") or {}
    if state.get("over"):
        record["turn_deadline"] = None
        return
    record["turn_started_at"] = now_utc
    record["turn_deadline"] = now_utc + timedelta(seconds=PVP_TURN_LIMIT_SECONDS)
    record["timer_turn"] = int(state.get("turn", 1))
    record["timer_turn_player"] = state.get("turn_player")


def _pvp_turn_timer_payload(record, now_utc=None):
    if record.get("mode") != "pvp":
        return None
    state = record.get("state") or {}
    if state.get("over"):
        return None
    deadline = record.get("turn_deadline")
    if deadline is None:
        return None
    now_utc = now_utc or datetime.now(timezone.utc)
    remaining_seconds = max(0.0, (deadline - now_utc).total_seconds())
    return {
        "limit_seconds": PVP_TURN_LIMIT_SECONDS,
        "remaining_seconds": remaining_seconds,
        "deadline_epoch_ms": int(deadline.timestamp() * 1000),
        "server_now_epoch_ms": int(now_utc.timestamp() * 1000),
        "turn": int(state.get("turn", 1)),
        "turn_player": state.get("turn_player"),
    }


def _expire_pvp_turn_if_due(match, now_utc=None):
    now_utc = now_utc or datetime.now(timezone.utc)
    if match.get("mode") != "pvp":
        return False
    state_now = match.get("state") or {}
    if state_now.get("over"):
        return False
    deadline = match.get("turn_deadline")
    if deadline is None or now_utc < deadline:
        return False

    next_state = deepcopy(state_now)
    prev_turn_player = next_state.get("turn_player")
    next_state["pending_decision"] = None
    next_state["pending_battle"] = None
    if next_state.get("chain", {}).get("status") != "closed":
        next_state["chain"] = {"status": "closed", "links": [], "priority_player": None}
    next_state.pop("_paid_spell_recovery", None)

    next_version = int(state_now.get("version", 1))
    events = match.setdefault("events", [])
    replay_events = match.setdefault("replay_events", [])

    hand = next_state["players"][prev_turn_player]["hand"]
    if not next_state.get("over") and len(hand) > MAX_HAND_SIZE:
        discard_count = len(hand) - MAX_HAND_SIZE
        chosen_cards = random.sample(hand, discard_count)
        chosen_ids = [card["instance_id"] for card in chosen_cards]
        next_state["pending_decision"] = {
            "type": "end_phase_discard",
            "player": prev_turn_player,
            "count": discard_count,
            "source_instance_id": None,
        }
        complete_pending_discard(next_state, prev_turn_player, chosen_ids)
        next_state.pop("_ai_turn_stages", None)
        next_version += 1
        next_state["version"] = next_version
        discard_event = {
            "version": next_version,
            "actor_side": prev_turn_player,
            "action_type": "timeout_discard",
            "attacker_instance_id": None,
            "defender_instance_id": None,
            "source_instance_id": None,
            "target_instance_ids": chosen_ids,
            "state": deepcopy(next_state),
        }
        events.append(discard_event)
        replay_events.append(discard_event)

    if not next_state.get("over"):
        _duel_action_engine._end_turn(next_state, prev_turn_player)
        next_state.pop("_ai_turn_stages", None)
        next_version += 1
        next_state["version"] = next_version
        timeout_event = {
            "version": next_version,
            "actor_side": prev_turn_player,
            "action_type": "turn_timeout",
            "attacker_instance_id": None,
            "defender_instance_id": None,
            "source_instance_id": None,
            "target_instance_ids": [],
            "state": deepcopy(next_state),
        }
        events.append(timeout_event)
        replay_events.append(timeout_event)

    match["state"] = next_state
    if len(events) > 25:
        del events[:-25]

    if next_state.get("over"):
        match["turn_deadline"] = None
    else:
        _reset_pvp_turn_timer(match, now_utc=now_utc)
    return True


def _pvp_timer_watchdog_loop():
    while True:
        time.sleep(0.5)
        now_utc = datetime.now(timezone.utc)
        updated_match_ids = []
        report_snapshots = []
        with _duel_sessions_lock:
            for match_id, match in list(_duel_matches.items()):
                try:
                    if _expire_pvp_turn_if_due(match, now_utc=now_utc):
                        updated_match_ids.append(match_id)
                        if match["state"].get("over") and not match.get("battle_report_saved"):
                            match["battle_report_saved"] = True
                            report_snapshots.append(deepcopy(match))
                except Exception:
                    app.logger.exception("PvP turn timeout failed for match %s", match_id)
        for snapshot in report_snapshots:
            _save_pvp_battle_reports(snapshot)
        for match_id in updated_match_ids:
            _notify_pvp_match_update(match_id)


def _ensure_pvp_timer_watchdog():
    global _pvp_timer_watchdog_started
    if _pvp_timer_watchdog_started:
        return
    with _pvp_timer_watchdog_lock:
        if _pvp_timer_watchdog_started:
            return
        thread = threading.Thread(
            target=_pvp_timer_watchdog_loop,
            name="pvp-turn-timer-watchdog",
            daemon=True,
        )
        thread.start()
        _pvp_timer_watchdog_started = True


def _serialize_duel_match_for_user(record, user, side=None):
    viewer_side = side or record.get("seats", {}).get(user["id"], "player")
    profiles = record.get("profiles") or {}
    viewer_profile = profiles.get(viewer_side) or _build_match_user_profile(
        user["player_name"], user.get("selected_character_id")
    )
    opp_side = opponent_of(viewer_side)
    opp_profile = profiles.get(opp_side) or {}
    payload = _public_duel_state(
        record["state"],
        viewer_profile.get("player_name") or user["player_name"],
        viewer_profile.get("selected_character_id"),
        viewer_side=viewer_side,
        opponent_name=opp_profile.get("player_name"),
        opponent_character_id=opp_profile.get("selected_character_id"),
        selected_avatar_id=viewer_profile.get("selected_avatar_id"),
        opponent_avatar_id=opp_profile.get("selected_avatar_id"),
    )
    turn_timer = _pvp_turn_timer_payload(record)
    if turn_timer is not None:
        payload["turn_timer"] = turn_timer
    return payload


def _deck_number_for_side(record, side):
    deck_numbers = record.get("deck_numbers") or {}
    if side in deck_numbers:
        return deck_numbers[side]
    return record.get("deck_number")


def _load_room_member(cursor, user):
    account = cursor.execute(
        "SELECT Id, PlayerName, SelectedAvatarId FROM dbo.Users WHERE Id = ?",
        user["id"],
    ).fetchone()
    if not account:
        return None
    progress = _progress_state(cursor, user["id"])
    snapshot = _deck_snapshot(cursor, user["id"])
    selected_deck_number = snapshot.get("selected_deck_number")
    selected_deck = next(
        (item for item in snapshot.get("decks", []) if item["number"] == selected_deck_number),
        None,
    )
    selected_avatar_id = (
        account.SelectedAvatarId
        if account.SelectedAvatarId in AVATAR_ITEM_IDS
        else None
    )
    return {
        "user_id": int(user["id"]),
        "player_name": account.PlayerName,
        "selected_character_id": progress.get("selected_character_id") if progress else user.get("selected_character_id"),
        "selected_avatar_id": selected_avatar_id,
        "level": int(progress.get("level", 1)) if progress else 1,
        "progress_percent": int(progress.get("progress_percent", 0)) if progress else 0,
        "deck_number": selected_deck_number,
        "deck_name": selected_deck["name"] if selected_deck else None,
        "deck_error": selected_deck["duel_error"] if selected_deck else "Chưa chọn bộ bài hợp lệ.",
    }


def _find_member_slot(room, user_id):
    for slot_name in ("left", "right", "top"):
        member = room["slots"].get(slot_name)
        if member and member["user_id"] == user_id:
            return slot_name, member
    return None, None


def _remove_user_from_room_locked(user_id):
    old_code = _user_room_codes.pop(user_id, None)
    if not old_code:
        return None
    room = _pvp_rooms.get(old_code)
    if not room:
        return None
    slot_name, _ = _find_member_slot(room, user_id)
    if slot_name:
        room["slots"][slot_name] = None
    remaining = [
        room["slots"][name]
        for name in ("left", "right", "top")
        if room["slots"].get(name) is not None
    ]
    if not remaining:
        _pvp_rooms.pop(old_code, None)
        return old_code
    if room["host_user_id"] == user_id:
        room["host_user_id"] = remaining[0]["user_id"]
    if room["status"] == "playing" and (not room["slots"]["left"] or not room["slots"]["right"]):
        room["status"] = "waiting"
        room["match_id"] = None
    room["version"] += 1
    room["updated_at"] = time.time()
    return old_code


def _notify_pvp_room_update(room_code):
    code = str(room_code or "").strip()
    if not code:
        return
    with _pvp_rooms_lock:
        room_exists = code in _pvp_rooms
    if not room_exists:
        _ws_hub.push_room_snapshots(code, lambda _uid: None)
        return

    def _build_for_user(uid):
        with _pvp_rooms_lock:
            room = _pvp_rooms.get(code)
            if not room:
                return None
            slot_name, _ = _find_member_slot(room, uid)
            if not slot_name:
                return None
            return _public_room_state(room, uid)

    _ws_hub.push_room_snapshots(code, _build_for_user)


def _public_room_state(room, viewer_user_id):
    viewer_slot, _ = _find_member_slot(room, viewer_user_id)
    left_member = room["slots"].get("left")
    right_member = room["slots"].get("right")
    return {
        "code": room["code"],
        "host_user_id": room["host_user_id"],
        "is_host": room["host_user_id"] == viewer_user_id,
        "viewer_slot": viewer_slot,
        "status": room["status"],
        "match_id": room.get("match_id"),
        "version": room["version"],
        "can_start": bool(
            room["host_user_id"] == viewer_user_id
            and left_member
            and right_member
            and not left_member.get("deck_error")
            and not right_member.get("deck_error")
        ),
        "slots": {
            slot_name: deepcopy(room["slots"].get(slot_name))
            for slot_name in ("top", "left", "right")
        },
    }


@app.post("/api/arena/rooms")
def api_arena_create_room():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            member = _load_room_member(cursor, user)
            if not member:
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404
    except AuthConfigurationError as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    with _pvp_rooms_lock:
        left_code = _remove_user_from_room_locked(user["id"])
        code = None
        for _ in range(32):
            candidate = str(100000 + secrets.randbelow(900000))
            if candidate not in _pvp_rooms:
                code = candidate
                break
        if not code:
            return jsonify(error="Không thể tạo mã phòng lúc này, thử lại sau."), 503
        room = {
            "code": code,
            "host_user_id": user["id"],
            "slots": {
                "top": None,
                "left": member,
                "right": None,
            },
            "status": "waiting",
            "match_id": None,
            "version": 1,
            "updated_at": time.time(),
        }
        _pvp_rooms[code] = room
        _user_room_codes[user["id"]] = code
        payload = _public_room_state(room, user["id"])
    if left_code:
        _notify_pvp_room_update(left_code)
    return jsonify(room=payload), 201


@app.post("/api/arena/rooms/join")
def api_arena_join_room():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    code = str(_request_data().get("code") or "").strip()
    if not re.fullmatch(r"\d{6}", code):
        return jsonify(error="Vui lòng nhập đủ 6 chữ số mã phòng."), 400

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            member = _load_room_member(cursor, user)
            if not member:
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404
    except AuthConfigurationError as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    left_code = None
    with _pvp_rooms_lock:
        room = _pvp_rooms.get(code)
        if not room:
            return jsonify(error=f"Không tìm thấy phòng {code}."), 404
        existing_slot, _ = _find_member_slot(room, user["id"])
        if existing_slot:
            room["slots"][existing_slot] = member
            room["version"] += 1
            room["updated_at"] = time.time()
            payload = _public_room_state(room, user["id"])
        else:
            if room["status"] == "playing":
                return jsonify(error="Phòng này đã bắt đầu trận đấu."), 409
            target_slot = next(
                (slot_name for slot_name in ("right", "left", "top") if room["slots"].get(slot_name) is None),
                None,
            )
            if not target_slot:
                return jsonify(error="Phòng đấu đã đầy."), 409
            left_code = _remove_user_from_room_locked(user["id"])
            room["slots"][target_slot] = member
            room["version"] += 1
            room["updated_at"] = time.time()
            _user_room_codes[user["id"]] = code
            payload = _public_room_state(room, user["id"])
    if left_code and left_code != code:
        _notify_pvp_room_update(left_code)
    _notify_pvp_room_update(code)
    return jsonify(room=payload)


@app.get("/api/arena/rooms/<code>")
def api_arena_get_room(code):
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    with _pvp_rooms_lock:
        room = _pvp_rooms.get(str(code).strip())
        if not room:
            return jsonify(error="Phòng đấu không còn tồn tại."), 404
        slot_name, _ = _find_member_slot(room, user["id"])
        if not slot_name:
            return jsonify(error="Bạn không còn ở trong phòng đấu này."), 403
        payload = _public_room_state(room, user["id"])
    return jsonify(room=payload)


@app.post("/api/arena/rooms/<code>/seat")
def api_arena_room_seat(code):
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    action = str(_request_data().get("action") or "toggle").strip().lower()
    room_code = str(code).strip()
    with _pvp_rooms_lock:
        room = _pvp_rooms.get(room_code)
        if not room:
            return jsonify(error="Phòng đấu không còn tồn tại."), 404
        if room["status"] == "playing":
            return jsonify(error="Trận đấu đã bắt đầu, không thể đổi vị trí."), 409
        current_slot, member = _find_member_slot(room, user["id"])
        if not current_slot or not member:
            return jsonify(error="Bạn không ở trong phòng đấu này."), 403

        if action == "toggle":
            action = "spectate" if current_slot in {"left", "right"} else "battle"
        if action == "spectate" and current_slot in {"left", "right"}:
            if room["slots"].get("top") is not None:
                return jsonify(error="Vị trí chờ đang có người ngồi."), 409
            room["slots"][current_slot] = None
            room["slots"]["top"] = member
        elif action == "battle" and current_slot == "top":
            open_seat = next(
                (slot_name for slot_name in ("left", "right") if room["slots"].get(slot_name) is None),
                None,
            )
            if not open_seat:
                return jsonify(error="Cả 2 vị trí chiến đấu đã có người."), 409
            room["slots"]["top"] = None
            room["slots"][open_seat] = member
        elif action == "sync":
            pass
        else:
            return jsonify(error="Không thể đổi sang vị trí yêu cầu."), 409

        room["version"] += 1
        room["updated_at"] = time.time()
        payload = _public_room_state(room, user["id"])
    _notify_pvp_room_update(room_code)
    return jsonify(room=payload)


@app.post("/api/arena/rooms/<code>/sync-deck")
def api_arena_room_sync_deck(code):
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            member = _load_room_member(cursor, user)
            if not member:
                return jsonify(error="Không tìm thấy tài khoản."), 404
    except AuthConfigurationError as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    room_code = str(code).strip()
    with _pvp_rooms_lock:
        room = _pvp_rooms.get(room_code)
        if not room:
            return jsonify(error="Phòng đấu không còn tồn tại."), 404
        slot_name, _ = _find_member_slot(room, user["id"])
        if not slot_name:
            return jsonify(error="Bạn không ở trong phòng đấu này."), 403
        room["slots"][slot_name] = member
        room["version"] += 1
        room["updated_at"] = time.time()
        payload = _public_room_state(room, user["id"])
    _notify_pvp_room_update(room_code)
    return jsonify(room=payload)


@app.post("/api/arena/rooms/<code>/leave")
def api_arena_leave_room(code):
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    left_code = None
    with _pvp_rooms_lock:
        room = _pvp_rooms.get(str(code).strip())
        if room:
            slot_name, _ = _find_member_slot(room, user["id"])
            if slot_name:
                left_code = _remove_user_from_room_locked(user["id"])
    if left_code:
        _notify_pvp_room_update(left_code)
    return jsonify(message="Đã rời phòng đấu.")


class PvPMatchSetupError(Exception):
    def __init__(self, message, status_code=400, offending_user_id=None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.offending_user_id = offending_user_id


def _create_pvp_duel_record(left_ref, right_ref):
    left_uid = left_ref["user_id"] if "user_id" in left_ref else left_ref["id"]
    right_uid = right_ref["user_id"] if "user_id" in right_ref else right_ref["id"]
    with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
        cursor = connection.cursor()
        left_bundle = _load_room_member(cursor, {"id": left_uid, **left_ref})
        right_bundle = _load_room_member(cursor, {"id": right_uid, **right_ref})
        if not left_bundle:
            raise PvPMatchSetupError(
                "Không tìm thấy thông tin tài khoản của đấu thủ.",
                status_code=404,
                offending_user_id=left_uid,
            )
        if not right_bundle:
            raise PvPMatchSetupError(
                "Không tìm thấy thông tin tài khoản của đấu thủ.",
                status_code=404,
                offending_user_id=right_uid,
            )
        left_deck, left_snap, left_err = _load_selected_duel_deck(cursor, left_uid)
        if left_err:
            raise PvPMatchSetupError(
                f"{left_bundle['player_name']}: {left_err}",
                status_code=400,
                offending_user_id=left_uid,
            )
        right_deck, right_snap, right_err = _load_selected_duel_deck(cursor, right_uid)
        if right_err:
            raise PvPMatchSetupError(
                f"{right_bundle['player_name']}: {right_err}",
                status_code=400,
                offending_user_id=right_uid,
            )
        catalog = _load_card_catalog()

    cards_by_id = {str(card["id"]): card for card in catalog}
    p1_deck = _expand_duel_deck(left_deck["main_cards"], cards_by_id)
    p1_extra = _expand_duel_deck(left_deck["extra_cards"], cards_by_id)
    p2_deck = _expand_duel_deck(right_deck["main_cards"], cards_by_id)
    p2_extra = _expand_duel_deck(right_deck["extra_cards"], cards_by_id)
    first_player = secrets.choice(("player", "ai"))
    state = create_duel_state(
        p1_deck,
        p2_deck,
        player_extra_deck=p1_extra,
        ai_extra_deck=p2_extra,
        first_player=first_player,
        mode="pvp",
    )
    left_deck_num = (left_snap or {}).get("selected_deck_number") or left_deck.get("number")
    right_deck_num = (right_snap or {}).get("selected_deck_number") or right_deck.get("number")
    record = {
        "match_id": state["match_id"],
        "mode": "pvp",
        "deck_number": left_deck_num,
        "deck_numbers": {
            "player": left_deck_num,
            "ai": right_deck_num,
        },
        "seats": {
            left_uid: "player",
            right_uid: "ai",
        },
        "profiles": {
            "player": _build_match_user_profile(
                left_bundle["player_name"],
                left_bundle.get("selected_character_id"),
                left_bundle.get("selected_avatar_id"),
            ),
            "ai": _build_match_user_profile(
                right_bundle["player_name"],
                right_bundle.get("selected_character_id"),
                right_bundle.get("selected_avatar_id"),
            ),
        },
        "state": state,
        "events": [],
        "replay_initial_state": deepcopy(state),
        "replay_events": [],
        "battle_report_saved": False,
    }
    _reset_pvp_turn_timer(record)
    _ensure_pvp_timer_watchdog()
    with _duel_sessions_lock:
        _duel_matches[state["match_id"]] = record
        _duel_sessions[left_uid] = record
        _duel_sessions[right_uid] = record
    return record, left_bundle, right_bundle


@app.post("/api/arena/rooms/<code>/start")
def api_arena_start_room(code):
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    with _pvp_rooms_lock:
        room = _pvp_rooms.get(str(code).strip())
        if not room:
            return jsonify(error="Phòng đấu không còn tồn tại."), 404
        if room["host_user_id"] != user["id"]:
            return jsonify(error="Chỉ chủ phòng mới có thể bắt đầu trận đấu."), 403
        left_member = room["slots"].get("left")
        right_member = room["slots"].get("right")
        if not left_member or not right_member:
            return jsonify(error="Cần đủ 2 đấu thủ ở vị trí Trái và Phải để bắt đầu."), 409
        if left_member["user_id"] == right_member["user_id"]:
            return jsonify(error="Hai đấu thủ phải là 2 tài khoản khác nhau."), 400

    try:
        _ensure_schema()
        record, left_bundle, right_bundle = _create_pvp_duel_record(left_member, right_member)
    except PvPMatchSetupError as error:
        return jsonify(error=error.message), error.status_code
    except DuelRuleError as error:
        return jsonify(error=str(error)), 400
    except AuthConfigurationError as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)
    except (OSError, json.JSONDecodeError, ValueError) as error:
        app.logger.error("Could not start PvP duel: %s", error)
        return jsonify(error="Không thể tải dữ liệu bài để bắt đầu trận PvP."), 500

    match_id = record["match_id"]
    room_code = str(code).strip()
    with _pvp_rooms_lock:
        room = _pvp_rooms.get(room_code)
        if not room:
            return jsonify(error="Phòng đấu đã đóng."), 404
        room["slots"]["left"] = left_bundle
        room["slots"]["right"] = right_bundle
        room["status"] = "playing"
        room["match_id"] = match_id
        room["version"] += 1
        room["updated_at"] = time.time()
        payload = _public_room_state(room, user["id"])
    _notify_pvp_room_update(room_code)
    return jsonify(room=payload, match_id=match_id), 201


def _prune_matchmaking_queue_locked(now=None):
    current = now if now is not None else time.time()
    _pvp_matchmaking_queue[:] = [
        entry
        for entry in _pvp_matchmaking_queue
        if current - entry.get("last_seen_at", entry.get("queued_at", 0)) <= 20
    ]


@app.post("/api/arena/matchmaking/join")
def api_arena_matchmaking_join():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            member = _load_room_member(cursor, user)
            if not member:
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404
            _deck, _snap, deck_error = _load_selected_duel_deck(cursor, user["id"])
            if deck_error:
                return jsonify(error=deck_error), 400
    except AuthConfigurationError as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    uid = user["id"]
    with _duel_sessions_lock:
        existing_match = _duel_sessions.get(uid)
        if (
            existing_match
            and existing_match.get("mode") == "pvp"
            and not existing_match["state"].get("over")
        ):
            opp_side = opponent_of(
                "player" if existing_match["seats"].get(uid) == "player" else "ai"
            )
            opp_info = existing_match["state"]["players"][opp_side]
            return (
                jsonify(
                    status="matched",
                    match_id=existing_match["state"]["match_id"],
                    opponent={
                        "player_name": opp_info.get("name"),
                        "selected_character_id": opp_info.get("selected_character_id"),
                    },
                ),
                200,
            )
    now = time.time()
    opponent_entry = None
    with _pvp_matchmaking_lock:
        _prune_matchmaking_queue_locked(now)
        _pvp_matchmaking_results.pop(uid, None)
        _pvp_matchmaking_queue[:] = [
            entry for entry in _pvp_matchmaking_queue if entry["user_id"] != uid
        ]
        if _pvp_matchmaking_queue:
            opponent_entry = _pvp_matchmaking_queue.pop(0)
        else:
            _pvp_matchmaking_queue.append(
                {
                    "user_id": uid,
                    "player_name": member["player_name"],
                    "selected_character_id": member.get("selected_character_id"),
                    "queued_at": now,
                    "last_seen_at": now,
                }
            )
            return jsonify(status="searching", queue_size=len(_pvp_matchmaking_queue))

    try:
        record, p1_bundle, p2_bundle = _create_pvp_duel_record(opponent_entry, member)
    except PvPMatchSetupError as error:
        if error.offending_user_id != uid:
            with _pvp_matchmaking_lock:
                _pvp_matchmaking_queue.append(
                    {
                        "user_id": uid,
                        "player_name": member["player_name"],
                        "selected_character_id": member.get("selected_character_id"),
                        "queued_at": now,
                        "last_seen_at": time.time(),
                    }
                )
            return jsonify(status="searching", queue_size=1)
        return jsonify(error=error.message), error.status_code
    except DuelRuleError as error:
        return jsonify(error=str(error)), 400
    except AuthConfigurationError as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)
    except (OSError, json.JSONDecodeError, ValueError) as error:
        app.logger.error("Could not start matchmaking PvP duel: %s", error)
        return jsonify(error="Không thể tạo trận đấu PvP lúc này."), 500

    match_id = record["match_id"]
    with _pvp_matchmaking_lock:
        _pvp_matchmaking_results[opponent_entry["user_id"]] = {
            "match_id": match_id,
            "opponent_name": p2_bundle["player_name"],
            "opponent_character_id": p2_bundle.get("selected_character_id"),
            "created_at": time.time(),
        }
    _ws_hub.push_user(
        opponent_entry["user_id"],
        {
            "type": "matchmaking_matched",
            "status": "matched",
            "match_id": match_id,
            "opponent": {
                "player_name": p2_bundle["player_name"],
                "selected_character_id": p2_bundle.get("selected_character_id"),
            },
        },
        matchmaking_only=True,
    )
    return (
        jsonify(
            status="matched",
            match_id=match_id,
            opponent={
                "player_name": p1_bundle["player_name"],
                "selected_character_id": p1_bundle.get("selected_character_id"),
            },
        ),
        201,
    )


@app.get("/api/arena/matchmaking/status")
def api_arena_matchmaking_status():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    uid = user["id"]
    with _duel_sessions_lock:
        existing_match = _duel_sessions.get(uid)
        if (
            existing_match
            and existing_match.get("mode") == "pvp"
            and not existing_match["state"].get("over")
        ):
            opp_side = opponent_of(
                "player" if existing_match["seats"].get(uid) == "player" else "ai"
            )
            opp_info = existing_match["state"]["players"][opp_side]
            return (
                jsonify(
                    status="matched",
                    match_id=existing_match["state"]["match_id"],
                    opponent={
                        "player_name": opp_info.get("name"),
                        "selected_character_id": opp_info.get("selected_character_id"),
                    },
                ),
                200,
            )
    now = time.time()
    with _pvp_matchmaking_lock:
        matched = _pvp_matchmaking_results.get(uid)
        if matched:
            created_at = float(matched.get("created_at") or 0)
            match_id = matched.get("match_id")
            with _duel_sessions_lock:
                active_match = _duel_matches.get(match_id) if match_id else None
                is_active = bool(active_match and not active_match["state"].get("over"))
            if is_active and (now - created_at) <= 120:
                return jsonify(
                    status="matched",
                    match_id=match_id,
                    opponent={
                        "player_name": matched.get("opponent_name"),
                        "selected_character_id": matched.get("opponent_character_id"),
                    },
                )
            _pvp_matchmaking_results.pop(uid, None)
        _prune_matchmaking_queue_locked(now)
        for entry in _pvp_matchmaking_queue:
            if entry["user_id"] == uid:
                entry["last_seen_at"] = now
                return jsonify(status="searching", queue_size=len(_pvp_matchmaking_queue))
    with _duel_sessions_lock:
        session_match = _duel_sessions.get(uid)
        if (
            session_match
            and session_match.get("mode") == "pvp"
            and not session_match["state"].get("over")
        ):
            opp_side = opponent_of(
                "player" if session_match["seats"].get(uid) == "player" else "ai"
            )
            opp_info = session_match["state"]["players"][opp_side]
            return jsonify(
                status="matched",
                match_id=session_match["state"]["match_id"],
                opponent={
                    "player_name": opp_info.get("name"),
                    "selected_character_id": opp_info.get("selected_character_id"),
                },
            )
    return jsonify(status="idle")


@app.post("/api/arena/matchmaking/cancel")
def api_arena_matchmaking_cancel():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    uid = user["id"]
    with _pvp_matchmaking_lock:
        _pvp_matchmaking_results.pop(uid, None)
        _pvp_matchmaking_queue[:] = [
            entry for entry in _pvp_matchmaking_queue if entry["user_id"] != uid
        ]
    return jsonify(status="idle", message="Đã hủy tìm trận.")


@app.post("/api/duel/start")
def api_duel_start():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    deck_number = _request_data().get("deck_number")
    if (
        not isinstance(deck_number, int)
        or isinstance(deck_number, bool)
        or not 1 <= deck_number <= DECK_COUNT
    ):
        return jsonify(error="Bộ bài được chọn không hợp lệ."), 400

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            if not cursor.execute(
                "SELECT Id FROM dbo.Users WHERE Id = ?",
                user["id"],
            ).fetchone():
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404
            deck, _snapshot, deck_error = _load_selected_duel_deck(
                cursor, user["id"], required_deck_number=deck_number
            )
            if deck_error:
                status_code = 409 if "mở khóa" in deck_error or "thay đổi" in deck_error else 400
                return jsonify(error=deck_error), status_code
            catalog = _load_card_catalog()

        cards_by_id = {str(card["id"]): card for card in catalog}
        player_deck = _expand_duel_deck(deck["main_cards"], cards_by_id)
        player_extra_deck = _expand_duel_deck(deck["extra_cards"], cards_by_id)
        ai_deck = _build_duel_ai_deck(catalog)
        state = create_duel_state(
            player_deck,
            ai_deck,
            player_extra_deck=player_extra_deck,
            first_player="player",
            mode="ai",
        )
    except DuelRuleError as error:
        return jsonify(error=str(error)), 400
    except AuthConfigurationError as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)
    except (OSError, json.JSONDecodeError, ValueError) as error:
        app.logger.error("Could not create duel from card catalog: %s", error)
        return jsonify(error="Không thể tải dữ liệu bài để bắt đầu Duel."), 500

    record = {
        "match_id": state["match_id"],
        "mode": "ai",
        "deck_number": deck_number,
        "deck_numbers": {"player": deck_number},
        "seats": {user["id"]: "player"},
        "profiles": {
            "player": _build_match_user_profile(
                user["player_name"],
                user.get("selected_character_id"),
                user.get("selected_avatar_id"),
            ),
            "ai": _build_match_user_profile("Đối thủ AI", None, None),
        },
        "state": state,
        "events": [],
        "replay_initial_state": deepcopy(state),
        "replay_events": [],
        "battle_report_saved": False,
    }
    with _duel_sessions_lock:
        _duel_matches[state["match_id"]] = record
        _duel_sessions[user["id"]] = record
    return jsonify(
        match=_serialize_duel_match_for_user(record, user, side="player"),
        deck_number=deck_number,
    ), 201


def _serialize_pvp_event(
    event, viewer_side, viewer_name, viewer_char, opp_name, opp_char
):
    return {
        "version": event["version"],
        "actor_side": "me" if event["actor_side"] == viewer_side else "opp",
        "action_type": event["action_type"],
        **(
            {"attacker_instance_id": event["attacker_instance_id"]}
            if event.get("attacker_instance_id")
            else {}
        ),
        **(
            {"defender_instance_id": event["defender_instance_id"]}
            if event.get("defender_instance_id")
            else {}
        ),
        **(
            {"source_instance_id": event["source_instance_id"]}
            if event.get("source_instance_id")
            else {}
        ),
        **(
            {"target_instance_ids": list(event["target_instance_ids"])}
            if event.get("target_instance_ids")
            else {}
        ),
        **(
            {"zone_index": event["zone_index"]}
            if isinstance(event.get("zone_index"), int)
            and not isinstance(event.get("zone_index"), bool)
            else {}
        ),
        "match": _public_duel_state(
            event["state"],
            viewer_name,
            viewer_char,
            viewer_side=viewer_side,
            opponent_name=opp_name,
            opponent_character_id=opp_char,
        ),
    }


def _build_pvp_replay_perspectives(replay_payload):
    profiles = replay_payload.get("profiles") or {}
    initial_state = replay_payload.get("initial_state") or {}
    raw_events = replay_payload.get("events") or []
    perspectives = {}
    for side in ("player", "ai"):
        opp_side = opponent_of(side)
        viewer_profile = profiles.get(side) or {}
        opp_profile = profiles.get(opp_side) or {}
        viewer_name = viewer_profile.get("player_name") or "Duelist"
        viewer_char = viewer_profile.get("selected_character_id")
        opp_name = opp_profile.get("player_name") or "Đối thủ"
        opp_char = opp_profile.get("selected_character_id")
        perspectives[side] = {
            "viewer_side": side,
            "initial_match": _public_duel_state(
                initial_state,
                viewer_name,
                viewer_char,
                viewer_side=side,
                opponent_name=opp_name,
                opponent_character_id=opp_char,
            ),
            "events": [
                _serialize_pvp_event(
                    event,
                    side,
                    viewer_name,
                    viewer_char,
                    opp_name,
                    opp_char,
                )
                for event in raw_events
            ],
        }
    return perspectives


def _save_pvp_battle_reports(match):
    seats = match.get("seats") or {}
    if len(seats) < 2:
        return
    state = match.get("state") or {}
    if not state.get("over"):
        return
    profiles = match.get("profiles") or {}
    replay_payload = {
        "match_id": match.get("match_id") or state.get("match_id"),
        "profiles": profiles,
        "initial_state": match.get("replay_initial_state") or state,
        "events": match.get("replay_events") or [],
    }
    replay_json = json.dumps(replay_payload, ensure_ascii=False, separators=(",", ":"))
    ended_at = datetime.now(timezone.utc).replace(tzinfo=None)
    winner = state.get("winner")
    match_id = str(match.get("match_id") or state.get("match_id") or "")
    seat_items = list(seats.items())
    try:
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as conn:
            cursor = conn.cursor()
            for uid, seat in seat_items:
                opp_seat = opponent_of(seat)
                opp_uid = next(
                    (other_uid for other_uid, other_seat in seat_items if other_seat == opp_seat),
                    None,
                )
                my_profile = profiles.get(seat) or {}
                opp_profile = profiles.get(opp_seat) or {}
                outcome = (
                    "win"
                    if winner == seat
                    else ("lose" if winner == opp_seat else "draw")
                )
                report_id = uuid.uuid4().hex
                cursor.execute(
                    """
                    INSERT INTO dbo.PvpBattleReports (
                        Id, UserId, MatchId, Outcome, ViewerSide,
                        OpponentUserId, OpponentName, OpponentCharacterId,
                        PlayerName, PlayerCharacterId, EndedAtUtc, ReplayData
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    report_id,
                    int(uid),
                    match_id,
                    outcome,
                    seat,
                    int(opp_uid) if opp_uid is not None else None,
                    str(opp_profile.get("player_name") or "Đối thủ")[:64],
                    opp_profile.get("selected_character_id"),
                    str(my_profile.get("player_name") or "Duelist")[:64],
                    my_profile.get("selected_character_id"),
                    ended_at,
                    replay_json,
                )
                cursor.execute(
                    """
                    DELETE FROM dbo.PvpBattleReports
                    WHERE UserId = ?
                      AND Id NOT IN (
                          SELECT TOP (10) Id
                          FROM dbo.PvpBattleReports
                          WHERE UserId = ?
                          ORDER BY EndedAtUtc DESC, Id DESC
                      )
                    """,
                    int(uid),
                    int(uid),
                )
            if hasattr(conn, "commit"):
                conn.commit()
    except Exception:
        app.logger.exception("Failed to save PvP battle reports for match %s", match_id)


def _build_duel_state_response(match, viewer_user, viewer_side, since_version=None):
    current_version = int(match["state"].get("version", 1))
    if since_version is not None and current_version <= since_version:
        return {
            "unchanged": True,
            "version": current_version,
            "match_id": match["state"]["match_id"],
        }
    profiles = match.get("profiles") or {}
    viewer_profile = profiles.get(viewer_side) or {}
    opp_profile = profiles.get(opponent_of(viewer_side)) or {}
    viewer_name = viewer_profile.get("player_name") or viewer_user["player_name"]
    viewer_char = viewer_profile.get("selected_character_id")
    opp_name = opp_profile.get("player_name")
    opp_char = opp_profile.get("selected_character_id")
    response = {
        "match": _serialize_duel_match_for_user(match, viewer_user, side=viewer_side),
        "deck_number": _deck_number_for_side(match, viewer_side),
        "version": current_version,
    }
    if since_version is not None and match.get("events"):
        recent_events = [
            _serialize_pvp_event(
                event,
                viewer_side,
                viewer_name,
                viewer_char,
                opp_name,
                opp_char,
            )
            for event in match["events"]
            if event["version"] > since_version
        ]
        if recent_events:
            response["pvp_events"] = recent_events
    return response


def _notify_pvp_match_update(match_id, exclude_user_id=None):
    def _build_for_viewer(viewer_user, since_version):
        with _duel_sessions_lock:
            match, viewer_side = _resolve_match_for_user(viewer_user["id"], match_id)
            if not match or match["state"]["match_id"] != match_id:
                return None
            return _build_duel_state_response(
                match,
                viewer_user,
                viewer_side,
                since_version=since_version,
            )

    _ws_hub.push_duel_updates(
        match_id,
        _build_for_viewer,
        exclude_user_id=exclude_user_id,
    )


@app.get("/api/arena/battle-reports")
def api_arena_battle_reports():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as conn:
        rows = conn.cursor().execute(
            """
            SELECT TOP (10)
                Id, MatchId, Outcome, ViewerSide,
                OpponentName, OpponentCharacterId,
                PlayerName, PlayerCharacterId, EndedAtUtc
            FROM dbo.PvpBattleReports
            WHERE UserId = ?
            ORDER BY EndedAtUtc DESC, Id DESC
            """,
            int(user["id"]),
        ).fetchall()

    reports = []
    for row in rows:
        ended_at = row.EndedAtUtc
        ended_iso = (
            ended_at.replace(tzinfo=timezone.utc).isoformat().replace("+00:00", "Z")
            if isinstance(ended_at, datetime)
            else str(ended_at or "")
        )
        reports.append(
            {
                "id": row.Id,
                "match_id": row.MatchId,
                "outcome": row.Outcome,
                "viewer_side": row.ViewerSide,
                "opponent_name": row.OpponentName,
                "opponent_character_id": row.OpponentCharacterId,
                "player_name": row.PlayerName,
                "player_character_id": row.PlayerCharacterId,
                "ended_at": ended_iso,
            }
        )
    return jsonify(reports=reports)


@app.get("/api/arena/battle-reports/<report_id>")
def api_arena_battle_report_detail(report_id):
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as conn:
        row = conn.cursor().execute(
            """
            SELECT Id, MatchId, Outcome, ViewerSide,
                   OpponentName, OpponentCharacterId,
                   PlayerName, PlayerCharacterId, EndedAtUtc, ReplayData
            FROM dbo.PvpBattleReports
            WHERE Id = ? AND UserId = ?
            """,
            str(report_id),
            int(user["id"]),
        ).fetchone()

    if not row:
        return jsonify(error="Không tìm thấy chiến báo."), 404

    replay_payload = json.loads(row.ReplayData)
    perspectives = _build_pvp_replay_perspectives(replay_payload)
    ended_at = row.EndedAtUtc
    ended_iso = (
        ended_at.replace(tzinfo=timezone.utc).isoformat().replace("+00:00", "Z")
        if isinstance(ended_at, datetime)
        else str(ended_at or "")
    )
    return jsonify(
        report={
            "id": row.Id,
            "match_id": row.MatchId,
            "outcome": row.Outcome,
            "default_viewer_side": row.ViewerSide if row.ViewerSide in {"player", "ai"} else "player",
            "opponent_name": row.OpponentName,
            "opponent_character_id": row.OpponentCharacterId,
            "player_name": row.PlayerName,
            "player_character_id": row.PlayerCharacterId,
            "ended_at": ended_iso,
            "perspectives": perspectives,
        }
    )


@app.get("/api/duel/state")
def api_duel_state():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    match_id = request.args.get("match_id", "")
    if not match_id:
        return jsonify(error="Thiếu mã trận đấu."), 400
    raw_since_version = request.args.get("since_version")
    since_version = None
    if raw_since_version is not None and raw_since_version != "":
        try:
            since_version = int(raw_since_version)
        except ValueError:
            since_version = None

    with _duel_sessions_lock:
        match, viewer_side = _resolve_match_for_user(user["id"], match_id)
        if not match or match["state"]["match_id"] != match_id:
            return jsonify(error="Không tìm thấy trận đấu đang hoạt động."), 404
        response = _build_duel_state_response(
            match,
            user,
            viewer_side,
            since_version=since_version,
        )
    return jsonify(response)


@app.post("/api/duel/action")
def api_duel_action():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    data = _request_data()
    match_id = data.get("match_id")
    action = data.get("action")
    if not isinstance(match_id, str) or not match_id:
        return jsonify(error="Mã trận đấu không hợp lệ."), 400
    if not isinstance(action, dict):
        return jsonify(error="Hành động Duel không hợp lệ."), 400

    with _duel_sessions_lock:
        match, actor_side = _resolve_match_for_user(user["id"], match_id)
        if not match or match["state"]["match_id"] != match_id:
            return jsonify(error="Không tìm thấy trận đấu đang hoạt động."), 404
        prev_pending_battle = deepcopy(match["state"].get("pending_battle"))
        try:
            next_state = _duel_action_engine.apply(
                match["state"],
                player=actor_side,
                action=action,
            )
        except DuelRuleError as error:
            return jsonify(error=str(error)), 400
        ai_turn_stages = next_state.pop("_ai_turn_stages", [])
        next_version = int(match["state"].get("version", 1)) + 1
        next_state["version"] = next_version
        match["state"] = next_state
        if match.get("mode") == "pvp":
            if next_state.get("over"):
                match["turn_deadline"] = None
            elif (
                int(next_state.get("turn", 1)) != match.get("timer_turn")
                or next_state.get("turn_player") != match.get("timer_turn_player")
            ):
                _reset_pvp_turn_timer(match)
            event_attacker_id = None
            event_defender_id = None
            event_source_id = (
                action.get("source_instance_id")
                if isinstance(action.get("source_instance_id"), str)
                else None
            )
            raw_target_ids = (
                action.get("target_instance_ids")
                if isinstance(action.get("target_instance_ids"), list)
                else action.get("tribute_instance_ids")
            )
            event_target_ids = (
                [
                    target_id
                    for target_id in raw_target_ids
                    if isinstance(target_id, str) and target_id
                ]
                if isinstance(raw_target_ids, list)
                else []
            )
            if action.get("type") == "attack":
                event_attacker_id = action.get("attacker_instance_id")
                event_defender_id = action.get("defender_instance_id")
            elif (
                isinstance(prev_pending_battle, dict)
                and action.get("type")
                in {
                    "resolve_battle",
                    "pass_chain",
                    "activate_effect",
                    "maiden_attack_effect",
                    "skip_maiden_attack_effect",
                    "complete_card_selection",
                    "complete_ordeal_traveler_guess",
                }
            ):
                event_attacker_id = prev_pending_battle.get("attacker_instance_id")
                event_defender_id = prev_pending_battle.get("defender_instance_id")
            event_zone_index = action.get("zone_index")
            if not isinstance(event_zone_index, int) or isinstance(event_zone_index, bool):
                event_zone_index = None
            event_entry = {
                "version": next_version,
                "actor_side": actor_side,
                "action_type": action.get("type"),
                "attacker_instance_id": event_attacker_id,
                "defender_instance_id": event_defender_id,
                "source_instance_id": event_source_id,
                "target_instance_ids": event_target_ids,
                "zone_index": event_zone_index,
                "state": deepcopy(next_state),
            }
            events = match.setdefault("events", [])
            events.append(event_entry)
            if len(events) > 25:
                del events[:-25]
            match.setdefault("replay_events", []).append(event_entry)
        pvp_report_snapshot = None
        if match.get("mode") == "pvp" and next_state.get("over") and not match.get("battle_report_saved"):
            match["battle_report_saved"] = True
            pvp_report_snapshot = deepcopy(match)
        ai_mission_completed = False
        if (
            match.get("mode") != "pvp"
            and next_state.get("over")
            and not match.get("ai_mission_recorded")
        ):
            match["ai_mission_recorded"] = True
            ai_mission_completed = True
        response = {
            "match": _serialize_duel_match_for_user(match, user, side=actor_side),
            "deck_number": _deck_number_for_side(match, actor_side),
            "version": next_version,
            "ai_step_pending": bool(
                match.get("mode") != "pvp"
                and next_state.get("turn_player") == "ai"
                and isinstance(next_state.get("_pending_ai_turn"), dict)
                and not next_state.get("over")
                and not next_state.get("pending_decision")
                and next_state.get("chain", {}).get("status") == "closed"
            ),
        }
        is_pvp = match.get("mode") == "pvp"
        if ai_turn_stages:
            response["ai_stages"] = [
                {
                    "type": stage["type"],
                    "match": _public_duel_state(
                        stage["state"],
                        user["player_name"],
                        user.get("selected_character_id"),
                        viewer_side=actor_side,
                        selected_avatar_id=user.get("selected_avatar_id"),
                    ),
                    **{
                        key: stage[key]
                        for key in ("attacker_instance_id", "defender_instance_id")
                        if key in stage
                    },
                }
                for stage in ai_turn_stages
            ]
    if is_pvp:
        _notify_pvp_match_update(match_id, exclude_user_id=user["id"])
    if pvp_report_snapshot is not None:
        threading.Thread(
            target=_save_pvp_battle_reports,
            args=(pvp_report_snapshot,),
            daemon=True,
        ).start()
    if ai_mission_completed:
        _record_ai_duel_mission_completion(user["id"], match_id)
    return jsonify(response)


@app.post("/api/duel/abandon")
def api_duel_abandon():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    match_id = _request_data().get("match_id")
    if not isinstance(match_id, str) or not match_id:
        return jsonify(error="Mã trận đấu không hợp lệ."), 400
    is_pvp_abandon = False
    abandoned_room_code = None
    pvp_report_snapshot = None
    with _duel_sessions_lock:
        match, actor_side = _resolve_match_for_user(user["id"], match_id)
        if not match or match["state"]["match_id"] != match_id:
            return jsonify(error="Không tìm thấy trận đấu đang hoạt động."), 404
        if match.get("mode") == "pvp":
            is_pvp_abandon = True
            state = match["state"]
            if not state.get("over"):
                state["over"] = True
                state["winner"] = opponent_of(actor_side)
                state["abandon_by"] = actor_side
                next_version = int(state.get("version", 1)) + 1
                state["version"] = next_version
                abandon_event = {
                    "version": next_version,
                    "actor_side": actor_side,
                    "action_type": "abandon",
                    "state": deepcopy(state),
                }
                match.setdefault("events", []).append(abandon_event)
                match.setdefault("replay_events", []).append(abandon_event)
            if state.get("over") and not match.get("battle_report_saved"):
                match["battle_report_saved"] = True
                pvp_report_snapshot = deepcopy(match)
            _duel_sessions.pop(user["id"], None)
            still_active = any(
                uid in _duel_sessions and _duel_sessions[uid] is match
                for uid in match.get("seats", {})
            )
            if not still_active:
                _duel_matches.pop(match_id, None)
        else:
            _duel_sessions.pop(user["id"], None)
            _duel_matches.pop(match_id, None)
    with _pvp_rooms_lock:
        room_code = _user_room_codes.get(user["id"])
        room = _pvp_rooms.get(room_code) if room_code else None
        if room and room.get("match_id") == match_id:
            room["status"] = "waiting"
            room["match_id"] = None
            room["version"] += 1
            room["updated_at"] = time.time()
            abandoned_room_code = room_code
    if is_pvp_abandon:
        _notify_pvp_match_update(match_id, exclude_user_id=user["id"])
    if abandoned_room_code:
        _notify_pvp_room_update(abandoned_room_code)
    if pvp_report_snapshot is not None:
        threading.Thread(
            target=_save_pvp_battle_reports,
            args=(pvp_report_snapshot,),
            daemon=True,
        ).start()
    return jsonify(message="Đã kết thúc trận đấu.")


def _touch_ws_matchmaking_locked(user_id):
    now = time.time()
    for entry in _pvp_matchmaking_queue:
        if entry["user_id"] == user_id:
            entry["last_seen_at"] = now


def _subscribe_ws_duel(client, user, match_id, since_version=None):
    mid = str(match_id or "").strip()
    if not mid:
        return
    with _duel_sessions_lock:
        match, viewer_side = _resolve_match_for_user(user["id"], mid)
        if not match or match["state"]["match_id"] != mid:
            return
        _ws_hub.subscribe_match(client, mid, since_version=since_version)
        initial_payload = _build_duel_state_response(
            match,
            user,
            viewer_side,
            since_version=since_version,
        )
    if initial_payload and not initial_payload.get("unchanged"):
        if _ws_hub.send_json(client, {"type": "duel_state", "match_id": mid, **initial_payload}):
            client.set_match_version(mid, initial_payload.get("version"))


def _subscribe_ws_room(client, user, code):
    room_code = str(code or "").strip()
    if not room_code:
        return
    with _pvp_rooms_lock:
        room = _pvp_rooms.get(room_code)
        if not room:
            return
        slot_name, _ = _find_member_slot(room, user["id"])
        if not slot_name:
            return
        _ws_hub.subscribe_room(client, room_code)
        payload = _public_room_state(room, user["id"])
    _ws_hub.send_json(client, {"type": "room_update", "room": payload})


def _subscribe_ws_matchmaking(client, user):
    client.matchmaking = True
    uid = user["id"]
    matched_payload = None
    with _duel_sessions_lock:
        existing_match = _duel_sessions.get(uid)
        if (
            existing_match
            and existing_match.get("mode") == "pvp"
            and not existing_match["state"].get("over")
        ):
            opp_side = opponent_of(
                "player" if existing_match["seats"].get(uid) == "player" else "ai"
            )
            opp_info = existing_match["state"]["players"][opp_side]
            matched_payload = {
                "type": "matchmaking_matched",
                "status": "matched",
                "match_id": existing_match["state"]["match_id"],
                "opponent": {
                    "player_name": opp_info.get("name"),
                    "selected_character_id": opp_info.get("selected_character_id"),
                },
            }
    if not matched_payload:
        with _pvp_matchmaking_lock:
            matched = _pvp_matchmaking_results.get(uid)
            if matched:
                matched_payload = {
                    "type": "matchmaking_matched",
                    "status": "matched",
                    "match_id": matched["match_id"],
                    "opponent": {
                        "player_name": matched.get("opponent_name"),
                        "selected_character_id": matched.get("opponent_character_id"),
                    },
                }
            else:
                _touch_ws_matchmaking_locked(uid)
    if matched_payload:
        _ws_hub.send_json(client, matched_payload)


def _handle_ws_connection(ws):
    user = _current_user()
    if not user:
        try:
            ws.send(json.dumps({"type": "error", "code": 401, "error": "Phiên đăng nhập không còn hợp lệ."}, ensure_ascii=False))
        except Exception:
            pass
        return

    client = _ws_hub.register(ws, user)
    try:
        raw_since = request.args.get("since_version")
        since_version = None
        if raw_since is not None and raw_since != "":
            try:
                since_version = int(raw_since)
            except ValueError:
                since_version = None

        init_match_id = request.args.get("match_id")
        if init_match_id:
            _subscribe_ws_duel(client, user, init_match_id, since_version=since_version)

        init_room_code = request.args.get("code")
        if init_room_code:
            _subscribe_ws_room(client, user, init_room_code)

        if request.args.get("matchmaking") in {"1", "true", "yes"}:
            _subscribe_ws_matchmaking(client, user)

        _ws_hub.send_json(client, {"type": "connected", "user_id": user["id"]})

        while True:
            try:
                raw = ws.receive(timeout=15)
            except Exception:
                break
            if raw is None:
                if client.matchmaking:
                    with _pvp_matchmaking_lock:
                        _touch_ws_matchmaking_locked(user["id"])
                if not _ws_hub.send_json(client, {"type": "ping"}):
                    break
                continue
            if not isinstance(raw, str):
                continue
            try:
                msg = json.loads(raw)
            except ValueError:
                continue
            if not isinstance(msg, dict):
                continue
            msg_type = msg.get("type")
            if msg_type == "ping":
                if client.matchmaking:
                    with _pvp_matchmaking_lock:
                        _touch_ws_matchmaking_locked(user["id"])
                _ws_hub.send_json(client, {"type": "pong"})
            elif msg_type == "subscribe_duel":
                raw_sv = msg.get("since_version")
                sv = int(raw_sv) if isinstance(raw_sv, int) and not isinstance(raw_sv, bool) else None
                _subscribe_ws_duel(client, user, msg.get("match_id"), since_version=sv)
            elif msg_type == "subscribe_room":
                _subscribe_ws_room(client, user, msg.get("code"))
            elif msg_type == "unsubscribe_room":
                _ws_hub.subscribe_room(client, None)
            elif msg_type == "subscribe_matchmaking":
                _subscribe_ws_matchmaking(client, user)
            elif msg_type == "unsubscribe_matchmaking":
                client.matchmaking = False
            elif msg_type == "duel_ack":
                ack_mid = msg.get("match_id")
                ack_ver = msg.get("version")
                if isinstance(ack_mid, str) and isinstance(ack_ver, int) and not isinstance(ack_ver, bool):
                    client.set_match_version(ack_mid, ack_ver)
            elif msg_type == "duel_drag_arrow":
                arrow_mid = msg.get("match_id")
                if isinstance(arrow_mid, str) and arrow_mid:
                    with _duel_sessions_lock:
                        pvp_match, _actor_side = _resolve_match_for_user(user["id"], arrow_mid)
                        is_valid_pvp = bool(
                            pvp_match
                            and pvp_match.get("mode") == "pvp"
                            and pvp_match["state"].get("match_id") == arrow_mid
                        )
                    if is_valid_pvp:
                        active = bool(msg.get("active"))
                        raw_nx = msg.get("norm_x")
                        raw_ny = msg.get("norm_y")
                        norm_x = (
                            max(-0.5, min(1.5, float(raw_nx)))
                            if isinstance(raw_nx, (int, float)) and not isinstance(raw_nx, bool)
                            else None
                        )
                        norm_y = (
                            max(-0.5, min(1.5, float(raw_ny)))
                            if isinstance(raw_ny, (int, float)) and not isinstance(raw_ny, bool)
                            else None
                        )
                        source_index = msg.get("source_index")
                        relay_payload = {
                            "type": "duel_drag_arrow",
                            "match_id": arrow_mid,
                            "active": active,
                            "source_kind": msg.get("source_kind") if isinstance(msg.get("source_kind"), str) else None,
                            "source_index": source_index if isinstance(source_index, int) and not isinstance(source_index, bool) else None,
                            "source_instance_id": msg.get("source_instance_id") if isinstance(msg.get("source_instance_id"), str) else None,
                            "target_zone_key": msg.get("target_zone_key") if isinstance(msg.get("target_zone_key"), str) else None,
                            "direct_target": bool(msg.get("direct_target")),
                            "norm_x": norm_x,
                            "norm_y": norm_y,
                        }
                        _ws_hub.push_duel_ephemeral(
                            arrow_mid,
                            relay_payload,
                            exclude_user_id=user["id"],
                        )
    finally:
        _ws_hub.unregister(client)


if sock is not None:
    sock.route("/ws")(_handle_ws_connection)


@app.get("/api/decks")
def api_decks():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            if not cursor.execute(
                "SELECT Id FROM dbo.Users WHERE Id = ?",
                user["id"],
            ).fetchone():
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404
            if _ensure_starter_deck_slot(cursor, user["id"]):
                connection.commit()
            return jsonify(snapshot=_deck_snapshot(cursor, user["id"]))
    except (AuthConfigurationError, ValueError) as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)


@app.post("/api/decks/select")
def api_deck_select():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    data = _request_data()
    deck_number = data.get("deck_number")
    if (
        not isinstance(deck_number, int)
        or isinstance(deck_number, bool)
        or not 1 <= deck_number <= DECK_COUNT
    ):
        return jsonify(error="Bộ bài được chọn không hợp lệ."), 400

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            if not cursor.execute(
                "SELECT Id FROM dbo.Users WITH (UPDLOCK, ROWLOCK) WHERE Id = ?",
                user["id"],
            ).fetchone():
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404

            if deck_number == 1:
                _ensure_starter_deck_slot(cursor, user["id"])
            snapshot = _deck_snapshot(cursor, user["id"])
            deck = next(
                (item for item in snapshot["decks"] if item["number"] == deck_number),
                None,
            )
            if not deck or not deck["unlocked"]:
                return jsonify(error="Bộ bài chưa được mở khóa."), 409
            if deck["duel_error"]:
                return jsonify(error=deck["duel_error"]), 400

            existing = cursor.execute(
                """
                SELECT SelectedDeckNumber
                FROM dbo.PlayerDuelPreferences WITH (UPDLOCK, HOLDLOCK)
                WHERE UserId = ?
                """,
                user["id"],
            ).fetchone()
            if existing:
                cursor.execute(
                    """
                    UPDATE dbo.PlayerDuelPreferences
                    SET SelectedDeckNumber = ?, UpdatedAtUtc = SYSUTCDATETIME()
                    WHERE UserId = ?
                    """,
                    deck_number,
                    user["id"],
                )
            else:
                cursor.execute(
                    """
                    INSERT INTO dbo.PlayerDuelPreferences (UserId, SelectedDeckNumber)
                    VALUES (?, ?)
                    """,
                    user["id"],
                    deck_number,
                )
            connection.commit()
            return jsonify(snapshot=_deck_snapshot(cursor, user["id"]))
    except (AuthConfigurationError, ValueError) as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)


@app.post("/api/cards/dismantle")
def api_card_dismantle():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    data = _request_data()
    card_id = data.get("card_id")
    request_id = _request_id(data)
    if not isinstance(card_id, str) or not card_id.strip() or not request_id:
        return jsonify(error="Lá bài hoặc mã giao dịch không hợp lệ."), 400
    card_id = card_id.strip()

    try:
        catalog = {
            str(card.get("id")): card
            for card in _load_card_catalog()
            if card.get("id") is not None
        }
        card = catalog.get(card_id)
        if not card:
            return jsonify(error="Không tìm thấy lá bài trong thư viện."), 404
        fragment_item_id = _card_fragment_item(card)
    except ValueError as error:
        return jsonify(error=str(error)), 400
    except (OSError, json.JSONDecodeError) as error:
        app.logger.error("Could not load card catalog for dismantling: %s", error)
        return jsonify(error="Không thể tải dữ liệu bài."), 503

    amount = CARD_DISMANTLE_QUANTITY
    fragment = INVENTORY_ITEMS[fragment_item_id]
    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            account = cursor.execute(
                "SELECT Id FROM dbo.Users WITH (UPDLOCK, ROWLOCK) WHERE Id = ?",
                user["id"],
            ).fetchone()
            if not account:
                connection.rollback()
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404

            previous = _previous_action_response(
                cursor, user["id"], request_id, "dismantle_card"
            )
            if previous is not None:
                connection.commit()
                return jsonify(previous)

            owned_row = cursor.execute(
                """
                SELECT Quantity FROM dbo.PlayerCards WITH (UPDLOCK, HOLDLOCK)
                WHERE UserId = ? AND CardId = ?
                """,
                user["id"],
                card_id,
            ).fetchone()
            if not owned_row:
                connection.rollback()
                return jsonify(error="Bạn không sở hữu lá bài này."), 409

            owned_quantity = int(owned_row.Quantity)
            deck_row = cursor.execute(
                """
                SELECT COALESCE(SUM(Quantity), 0) AS Quantity
                FROM dbo.PlayerDeckCards
                WHERE UserId = ? AND CardId = ?
                """,
                user["id"],
                card_id,
            ).fetchone()
            deck_quantity = int(deck_row.Quantity) if deck_row else 0
            available_quantity = _available_card_quantity(
                owned_quantity, deck_quantity
            )
            if available_quantity < amount:
                connection.rollback()
                return jsonify(
                    error=(
                        f"Cần ít nhất {amount} bản sao chưa dùng trong bộ bài "
                        f"để tách; hiện có {available_quantity}."
                    )
                ), 409

            fragment_row = cursor.execute(
                """
                SELECT Quantity FROM dbo.PlayerInventory WITH (UPDLOCK, ROWLOCK)
                WHERE UserId = ? AND ItemId = ?
                """,
                user["id"],
                fragment_item_id,
            ).fetchone()
            if fragment_row and int(fragment_row.Quantity) >= 2147483647:
                connection.rollback()
                return jsonify(error="Số lượng mảnh nhận được vượt giới hạn kho vật phẩm."), 409

            remaining_quantity = owned_quantity - amount
            if remaining_quantity:
                cursor.execute(
                    """
                    UPDATE dbo.PlayerCards SET Quantity = ?
                    WHERE UserId = ? AND CardId = ?
                    """,
                    remaining_quantity,
                    user["id"],
                    card_id,
                )
            else:
                cursor.execute(
                    "DELETE FROM dbo.PlayerCards WHERE UserId = ? AND CardId = ?",
                    user["id"],
                    card_id,
                )

            if not _grant_inventory_item(
                cursor,
                user["id"],
                fragment_item_id,
                1,
                "Tách Bài",
                request_id,
            ):
                raise ActionRequestConflict("Mã giao dịch tách bài đã được sử dụng.")

            result = {
                "message": f"Tách thành công! Bạn nhận được {fragment['name']}.",
                "card_id": card_id,
                "owned_quantity": remaining_quantity,
                "deck_quantity": deck_quantity,
                "available_quantity": _available_card_quantity(
                    remaining_quantity, deck_quantity
                ),
                "reward": {
                    "id": fragment_item_id,
                    "kind": "fragment",
                    "name": fragment["name"],
                    "image": fragment["image"],
                    "amount": 1,
                },
                "inventory": _inventory_state(cursor, user["id"]),
            }
            _store_action_response(
                cursor, user["id"], request_id, "dismantle_card", result
            )
            connection.commit()
    except ActionRequestConflict as error:
        return jsonify(error=str(error)), 409
    except (AuthConfigurationError, ValueError) as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    return jsonify(result)


@app.post("/api/decks/save")
def api_deck_save():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    data = _request_data()
    deck_number = data.get("deck_number")
    expected_version = data.get("version")
    name = data.get("name")
    notes = data.get("notes", "")
    main_cards = data.get("main_cards")
    extra_cards = data.get("extra_cards")
    if (
        not isinstance(deck_number, int)
        or isinstance(deck_number, bool)
        or not 1 <= deck_number <= DECK_COUNT
        or not isinstance(expected_version, int)
        or isinstance(expected_version, bool)
        or not isinstance(name, str)
        or not isinstance(notes, str)
        or not isinstance(main_cards, list)
        or not isinstance(extra_cards, list)
    ):
        return jsonify(error="Thông tin lưu bộ bài không hợp lệ."), 400
    name = name.strip()
    notes = notes.strip()
    if not name or len(name) > 32 or len(notes) > 240:
        return jsonify(error="Tên bộ bài phải từ 1–32 ký tự, ghi chú tối đa 240 ký tự."), 400

    try:
        _ensure_schema()
        catalog = _load_card_catalog()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            account = cursor.execute(
                "SELECT Id FROM dbo.Users WITH (UPDLOCK, ROWLOCK) WHERE Id = ?",
                user["id"],
            ).fetchone()
            if not account:
                connection.rollback()
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404
            if deck_number == 1:
                _ensure_starter_deck_slot(cursor, user["id"])
            deck = cursor.execute(
                """
                SELECT IsUnlocked, Version FROM dbo.PlayerDecks WITH (UPDLOCK, ROWLOCK)
                WHERE UserId = ? AND DeckNumber = ?
                """,
                user["id"],
                deck_number,
            ).fetchone()
            if not deck or not deck.IsUnlocked:
                connection.rollback()
                return jsonify(error="Bộ bài này chưa được mở khóa."), 409
            if int(deck.Version) != expected_version:
                connection.rollback()
                return jsonify(error="Bộ bài đã được cập nhật ở nơi khác. Tải lại dữ liệu trước khi lưu."), 409
            owned_quantities = {
                row.CardId: int(row.Quantity)
                for row in cursor.execute(
                    """
                    SELECT CardId, Quantity FROM dbo.PlayerCards WITH (UPDLOCK, HOLDLOCK)
                    WHERE UserId = ?
                    """,
                    user["id"],
                ).fetchall()
            }
            normalized = _validate_deck_cards(
                main_cards,
                extra_cards,
                catalog,
                owned_quantities,
            )
            updated = cursor.execute(
                """
                UPDATE dbo.PlayerDecks
                SET Name = ?, Notes = ?, Version = Version + 1,
                    UpdatedAtUtc = SYSUTCDATETIME()
                WHERE UserId = ? AND DeckNumber = ? AND Version = ?
                """,
                name,
                notes,
                user["id"],
                deck_number,
                expected_version,
            )
            if updated.rowcount != 1:
                connection.rollback()
                return jsonify(error="Bộ bài đã được cập nhật ở nơi khác. Tải lại dữ liệu trước khi lưu."), 409
            cursor.execute(
                "DELETE FROM dbo.PlayerDeckCards WHERE UserId = ? AND DeckNumber = ?",
                user["id"],
                deck_number,
            )
            for location in ("main", "extra"):
                for sort_order, entry in enumerate(normalized[location]):
                    cursor.execute(
                        """
                        INSERT INTO dbo.PlayerDeckCards
                            (UserId, DeckNumber, Location, CardId, Quantity, SortOrder)
                        VALUES (?, ?, ?, ?, ?, ?)
                        """,
                        user["id"],
                        deck_number,
                        location,
                        entry["card_id"],
                        entry["quantity"],
                        sort_order,
                    )
            snapshot = _deck_snapshot(cursor, user["id"])
            connection.commit()
        return jsonify(snapshot=snapshot)
    except ValueError as error:
        return jsonify(error=str(error)), 400
    except (AuthConfigurationError, json.JSONDecodeError) as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)


@app.post("/api/decks/unlock")
def api_deck_unlock():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    data = _request_data()
    deck_number = data.get("deck_number")
    request_id = _request_id(data)
    if (
        not isinstance(deck_number, int)
        or isinstance(deck_number, bool)
        or not 1 <= deck_number <= DECK_COUNT
        or not request_id
    ):
        return jsonify(error="Bộ bài hoặc mã giao dịch không hợp lệ."), 400
    price = DECK_UNLOCK_PRICES.get(deck_number)
    if price is None:
        return jsonify(error="Giá mở khóa bộ bài này chưa được cấu hình."), 409

    action = f"unlock_deck_{deck_number}"
    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            account = cursor.execute(
                "SELECT Gems FROM dbo.Users WITH (UPDLOCK, ROWLOCK) WHERE Id = ?",
                user["id"],
            ).fetchone()
            if not account:
                connection.rollback()
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404
            previous = _previous_action_response(
                cursor,
                user["id"],
                request_id,
                action,
            )
            if previous is not None:
                connection.commit()
                return jsonify(previous)
            existing = cursor.execute(
                """
                SELECT IsUnlocked FROM dbo.PlayerDecks WITH (UPDLOCK, ROWLOCK)
                WHERE UserId = ? AND DeckNumber = ?
                """,
                user["id"],
                deck_number,
            ).fetchone()
            if existing and existing.IsUnlocked:
                connection.rollback()
                return jsonify(error="Bộ bài này đã được mở khóa."), 409
            if int(account.Gems) < price:
                connection.rollback()
                return jsonify(error="Bạn không đủ gem để mở khóa bộ bài này."), 409
            cursor.execute(
                "UPDATE dbo.Users SET Gems = Gems - ? WHERE Id = ?",
                price,
                user["id"],
            )
            if existing:
                cursor.execute(
                    """
                    UPDATE dbo.PlayerDecks
                    SET IsUnlocked = 1, Version = Version + 1,
                        UpdatedAtUtc = SYSUTCDATETIME()
                    WHERE UserId = ? AND DeckNumber = ? AND IsUnlocked = 0
                    """,
                    user["id"],
                    deck_number,
                )
            else:
                cursor.execute(
                    """
                    INSERT INTO dbo.PlayerDecks (UserId, DeckNumber, Name, IsUnlocked)
                    VALUES (?, ?, ?, 1)
                    """,
                    user["id"],
                    deck_number,
                    f"Bộ Bài {deck_number}",
                )
            result = {
                "message": f"Đã mở khóa Bộ Bài {deck_number}.",
                "snapshot": _deck_snapshot(cursor, user["id"]),
            }
            _store_action_response(cursor, user["id"], request_id, action, result)
            connection.commit()
        return jsonify(result)
    except ActionRequestConflict as error:
        return jsonify(error=str(error)), 409
    except (AuthConfigurationError, ValueError) as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)


@app.post("/api/decks/cards/seen")
def api_deck_card_seen():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401
    card_id = _request_data().get("card_id")
    if not isinstance(card_id, str) or not card_id.strip():
        return jsonify(error="Thẻ bài không hợp lệ."), 400

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            owned = cursor.execute(
                "SELECT 1 FROM dbo.PlayerCards WHERE UserId = ? AND CardId = ?",
                user["id"],
                card_id,
            ).fetchone()
            if not owned:
                connection.rollback()
                return jsonify(error="Bạn chưa sở hữu thẻ bài này."), 404
            cursor.execute(
                """
                UPDATE dbo.PlayerNewCards
                SET IsViewed = 1, ViewedAtUtc = SYSUTCDATETIME()
                WHERE UserId = ? AND CardId = ? AND IsViewed = 0
                """,
                user["id"],
                card_id,
            )
            cursor.execute(
                """
                IF NOT EXISTS (
                    SELECT 1 FROM dbo.PlayerNewCards
                    WHERE UserId = ? AND CardId = ?
                )
                    INSERT INTO dbo.PlayerNewCards
                        (UserId, CardId, IsViewed, ViewedAtUtc)
                    VALUES (?, ?, 1, SYSUTCDATETIME())
                """,
                user["id"],
                card_id,
                user["id"],
                card_id,
            )
            count = cursor.execute(
                """
                SELECT COUNT(*) AS NewCardsCount
                FROM dbo.PlayerCards owned
                LEFT JOIN dbo.PlayerNewCards new_cards
                    ON new_cards.UserId = owned.UserId
                    AND new_cards.CardId = owned.CardId
                WHERE owned.UserId = ? AND owned.Quantity > 0
                    AND (new_cards.CardId IS NULL OR new_cards.IsViewed = 0)
                """,
                user["id"],
            ).fetchone().NewCardsCount
            connection.commit()
        return jsonify(card_id=card_id, new_cards_count=int(count))
    except (AuthConfigurationError, ValueError) as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)


@app.get("/<path:asset>")
def frontend_asset(asset):
    if asset.startswith("assets/"):
        asset_path = BACKEND_DIR / asset
        if not asset_path.is_file() and asset.startswith("assets/images/"):
            if asset.lower().endswith((".png", ".jpg", ".jpeg")):
                webp_asset = f"{asset.rsplit('.', 1)[0]}.webp"
                if (BACKEND_DIR / webp_asset).is_file():
                    return send_from_directory(BACKEND_DIR, webp_asset)
        return send_from_directory(BACKEND_DIR, asset)
    if asset.startswith("js/"):
        return Response("Legacy frontend scripts have been replaced by the React application.", status=404)
    if asset in {"legacy-index.html", "legacy-duel.html"}:
        return redirect(url_for("game" if asset == "legacy-index.html" else "duel"))
    return send_from_directory(FRONTEND_DIR, asset)


@app.get("/api/session")
def api_session():
    user = _current_user()
    if not user:
        return jsonify(user=None)

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            account = cursor.execute(
                "SELECT PlayerName, SelectedAvatarId FROM dbo.Users WHERE Id = ?",
                user["id"],
            ).fetchone()
            progress = _progress_state(cursor, user["id"])
            unlocked = _unlocked_character_ids(cursor, user["id"])
            if _sync_unclaimed_online_attendance_to_mailbox(cursor, user["id"]) > 0:
                connection.commit()
            mailbox_badge_row = cursor.execute(
                """
                SELECT COUNT(1) AS BadgeCount
                FROM dbo.PlayerMailbox
                WHERE UserId = ? AND IsRead = 0
                """,
                user["id"],
            ).fetchone()
            mailbox_badge_count = (
                int(mailbox_badge_row.BadgeCount) if mailbox_badge_row else 0
            )
    except AuthConfigurationError as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    if not account or not progress:
        session.clear()
        return jsonify(user=None)
    user["player_name"] = account.PlayerName
    session["player_name"] = account.PlayerName
    character_id = progress["selected_character_id"]
    if character_id is not None and character_id not in CHARACTER_IDS:
        app.logger.error(
            "Invalid selected character %r for user id %s.",
            character_id,
            user["id"],
        )
        return jsonify(error="Nhân vật đại diện trong tài khoản không hợp lệ."), 500

    with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
        cursor = connection.cursor()
        if character_id and _apply_level_unlocks(cursor, user["id"], 0, int(progress["level"])):
            connection.commit()
            unlocked = _unlocked_character_ids(cursor, user["id"])
        starter_id = _starter_character_id(cursor, user["id"], character_id)

    selected_avatar_id = (
        account.SelectedAvatarId
        if account.SelectedAvatarId in AVATAR_ITEM_IDS
        else None
    )
    user["selected_character_id"] = character_id
    user["selected_avatar_id"] = selected_avatar_id
    user["progress"] = progress
    user["unlocked_characters"] = unlocked
    user["character_unlock_levels"] = _character_unlock_levels(starter_id)
    user["needs_character_selection"] = character_id is None
    user["mailbox_unread_count"] = mailbox_badge_count
    session["selected_character_id"] = character_id
    session["selected_avatar_id"] = selected_avatar_id
    return jsonify(user=user)


@app.get("/api/profile/rename-info")
def api_profile_rename_info():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            account = cursor.execute(
                """
                SELECT PlayerName, SuccessfulRenameCount
                FROM dbo.Users
                WHERE Id = ?
                """,
                user["id"],
            ).fetchone()
            inventory = cursor.execute(
                """
                SELECT Quantity FROM dbo.PlayerInventory
                WHERE UserId = ? AND ItemId = N'rename_card'
                """,
                user["id"],
            ).fetchone()
    except AuthConfigurationError as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    if not account:
        return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404
    successful_rename_count = int(account.SuccessfulRenameCount)
    rename_card_count = int(inventory.Quantity) if inventory else 0
    user["player_name"] = account.PlayerName
    session["player_name"] = account.PlayerName
    return jsonify(
        player_name=account.PlayerName,
        successful_rename_count=successful_rename_count,
        required_cards=_rename_card_cost(successful_rename_count),
        rename_card_count=rename_card_count,
    )


@app.get("/api/missions")
def api_missions():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            snapshot = _mission_snapshot(connection.cursor(), user["id"])
    except (AuthConfigurationError, ValueError) as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    if not snapshot:
        return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404
    return jsonify(snapshot=snapshot)


@app.post("/api/missions/claim")
def api_mission_claim():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    data = _request_data()
    mission_id = data.get("mission_id")
    request_id = _request_id(data)
    if not isinstance(mission_id, str) or mission_id not in MISSION_REWARDS or not request_id:
        return jsonify(error="Nhiệm vụ hoặc mã giao dịch không hợp lệ."), 400

    action = f"claim_mission_{mission_id}"
    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            account = cursor.execute(
                "SELECT Id FROM dbo.Users WITH (UPDLOCK, ROWLOCK) WHERE Id = ?",
                user["id"],
            ).fetchone()
            if not account:
                connection.rollback()
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404

            previous = _previous_action_response(
                cursor, user["id"], request_id, action
            )
            if previous is not None:
                connection.commit()
                return jsonify(previous)

            business_now = _business_datetime()
            business_date = business_now.date()
            period_start = _mission_period_start(mission_id, business_date)
            progress = cursor.execute(
                """
                SELECT Progress, IsClaimed
                FROM dbo.PlayerMissionProgress
                WHERE UserId = ? AND MissionId = ? AND PeriodStart = ?
                """,
                user["id"],
                mission_id,
                period_start,
            ).fetchone()
            if not progress or int(progress.Progress) < MISSION_REWARDS[mission_id]["target"]:
                connection.rollback()
                return jsonify(error="Nhiệm vụ chưa hoàn thành."), 409
            if progress.IsClaimed:
                connection.rollback()
                return jsonify(error="Phần thưởng nhiệm vụ này đã được nhận."), 409

            updated = cursor.execute(
                """
                UPDATE dbo.PlayerMissionProgress
                SET IsClaimed = 1, ClaimedAtUtc = SYSUTCDATETIME()
                WHERE UserId = ? AND MissionId = ? AND PeriodStart = ?
                    AND IsClaimed = 0 AND Progress >= ?
                """,
                user["id"],
                mission_id,
                period_start,
                MISSION_REWARDS[mission_id]["target"],
            )
            if updated.rowcount != 1:
                connection.rollback()
                return jsonify(error="Phần thưởng nhiệm vụ này đã được nhận."), 409

            rewards = _grant_quest_rewards(
                cursor,
                user["id"],
                MISSION_REWARDS[mission_id]["rewards"],
                f"mission_{mission_id}",
                request_id,
                business_date,
            )
            wallet = cursor.execute(
                "SELECT Gold, Gems FROM dbo.Users WHERE Id = ?",
                user["id"],
            ).fetchone()
            result = {
                "message": "Bạn đã nhận thưởng nhiệm vụ thành công!",
                "mission_id": mission_id,
                "rewards": rewards,
                "wallet": {"gold": int(wallet.Gold), "gems": int(wallet.Gems)},
                "inventory": _inventory_state(cursor, user["id"]),
                "snapshot": _mission_snapshot(cursor, user["id"], business_now),
            }
            _store_action_response(
                cursor, user["id"], request_id, action, result
            )
            connection.commit()
    except ActionRequestConflict as error:
        return jsonify(error=str(error)), 409
    except (AuthConfigurationError, ValueError) as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    return jsonify(result)


@app.post("/api/missions/chests/claim")
def api_activity_chest_claim():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    data = _request_data()
    chest_id = data.get("chest_id")
    request_id = _request_id(data)
    chest = next(
        (entry for entry in ACTIVITY_CHESTS if entry["id"] == chest_id),
        None,
    )
    if not chest or not request_id:
        return jsonify(error="Rương hoặc mã giao dịch không hợp lệ."), 400

    action = f"claim_chest_{chest_id}"
    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            account = cursor.execute(
                "SELECT Id FROM dbo.Users WITH (UPDLOCK, ROWLOCK) WHERE Id = ?",
                user["id"],
            ).fetchone()
            if not account:
                connection.rollback()
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404

            previous = _previous_action_response(
                cursor, user["id"], request_id, action
            )
            if previous is not None:
                connection.commit()
                return jsonify(previous)

            business_now = _business_datetime()
            business_date = business_now.date()
            week_start = _week_start(business_date)
            point_row = cursor.execute(
                """
                SELECT Points FROM dbo.PlayerActivityPoints
                WHERE UserId = ? AND WeekStart = ?
                """,
                user["id"],
                week_start,
            ).fetchone()
            points = int(point_row.Points) if point_row else 0
            if points < chest["threshold"]:
                connection.rollback()
                return jsonify(error="Bạn chưa đủ điểm năng động để nhận rương này."), 409

            claimed = cursor.execute(
                """
                SELECT 1 FROM dbo.PlayerActivityChestClaims
                WHERE UserId = ? AND WeekStart = ? AND ChestId = ?
                """,
                user["id"],
                week_start,
                chest_id,
            ).fetchone()
            if claimed:
                connection.rollback()
                return jsonify(error="Rương này đã được nhận trong tuần hiện tại."), 409

            cursor.execute(
                """
                INSERT INTO dbo.PlayerActivityChestClaims
                    (UserId, WeekStart, WeekEnd, ChestId)
                VALUES (?, ?, ?, ?)
                """,
                user["id"],
                week_start,
                week_start + timedelta(days=6),
                chest_id,
            )
            rewards = _grant_quest_rewards(
                cursor,
                user["id"],
                chest["rewards"],
                f"activity_{chest_id}",
                request_id,
                business_date,
            )
            wallet = cursor.execute(
                "SELECT Gold, Gems FROM dbo.Users WHERE Id = ?",
                user["id"],
            ).fetchone()
            result = {
                "message": "Chúc mừng bạn đã nhận thành công phần thưởng!",
                "chest_id": chest_id,
                "rewards": rewards,
                "wallet": {"gold": int(wallet.Gold), "gems": int(wallet.Gems)},
                "inventory": _inventory_state(cursor, user["id"]),
                "snapshot": _mission_snapshot(cursor, user["id"], business_now),
            }
            _store_action_response(
                cursor, user["id"], request_id, action, result
            )
            connection.commit()
    except ActionRequestConflict as error:
        return jsonify(error=str(error)), 409
    except (AuthConfigurationError, ValueError) as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    return jsonify(result)


@app.get("/api/inventory")
def api_inventory():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            inventory = _inventory_state(cursor, user["id"])
            progress = _progress_state(cursor, user["id"])
    except (AuthConfigurationError, ValueError) as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    if not progress:
        return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404
    return jsonify(
        inventory=inventory,
        progress=progress,
        item_shop=_item_shop_catalog(),
    )


@app.post("/api/fragments/merge")
def api_fragment_merge():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    data = _request_data()
    item_id = data.get("item_id")
    request_id = _request_id(data)
    if not isinstance(item_id, str) or not request_id:
        return jsonify(error="Mảnh hoặc mã giao dịch không hợp lệ."), 400
    try:
        recipe = _fragment_merge_recipe(item_id)
    except ValueError as error:
        status = 409 if item_id == "gr_fragment" else 400
        return jsonify(error=str(error)), status

    amount = recipe["quantity"]
    gold_cost = recipe["gold"]
    reward_item_id = recipe["reward_item"]
    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            wallet = cursor.execute(
                """
                SELECT Gold, Gems FROM dbo.Users WITH (UPDLOCK, ROWLOCK)
                WHERE Id = ?
                """,
                user["id"],
            ).fetchone()
            if not wallet:
                connection.rollback()
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404

            previous = _previous_action_response(
                cursor, user["id"], request_id, "merge_fragments"
            )
            if previous is not None:
                connection.commit()
                return jsonify(previous)

            fragment = cursor.execute(
                """
                SELECT Quantity FROM dbo.PlayerInventory WITH (UPDLOCK, ROWLOCK)
                WHERE UserId = ? AND ItemId = ?
                """,
                user["id"],
                item_id,
            ).fetchone()
            if not fragment or int(fragment.Quantity) < amount:
                connection.rollback()
                return jsonify(error=f"Bạn cần có đủ {amount} {INVENTORY_ITEMS[item_id]['name']}."), 409
            if int(wallet.Gold) < gold_cost:
                connection.rollback()
                return jsonify(error="Bạn không đủ Gold để ghép mảnh."), 409

            reward_row = cursor.execute(
                """
                SELECT Quantity FROM dbo.PlayerInventory WITH (UPDLOCK, ROWLOCK)
                WHERE UserId = ? AND ItemId = ?
                """,
                user["id"],
                reward_item_id,
            ).fetchone()
            if reward_row and int(reward_row.Quantity) >= 2147483647:
                connection.rollback()
                return jsonify(error="Số lượng mảnh nhận được vượt giới hạn kho vật phẩm."), 409

            updated_wallet = cursor.execute(
                """
                UPDATE dbo.Users
                SET Gold = Gold - ?
                OUTPUT INSERTED.Gold, INSERTED.Gems
                WHERE Id = ? AND Gold >= ?
                """,
                gold_cost,
                user["id"],
                gold_cost,
            ).fetchone()
            if not updated_wallet:
                connection.rollback()
                return jsonify(error="Bạn không đủ Gold để ghép mảnh."), 409

            remaining = int(fragment.Quantity) - amount
            if remaining:
                cursor.execute(
                    """
                    UPDATE dbo.PlayerInventory SET Quantity = ?
                    WHERE UserId = ? AND ItemId = ?
                    """,
                    remaining,
                    user["id"],
                    item_id,
                )
            else:
                cursor.execute(
                    "DELETE FROM dbo.PlayerInventory WHERE UserId = ? AND ItemId = ?",
                    user["id"],
                    item_id,
                )
            cursor.execute(
                """
                INSERT INTO dbo.PlayerItemEvents
                    (UserId, ItemId, Quantity, Source, RequestId)
                VALUES (?, ?, ?, N'Ghép Mảnh', NULL)
                """,
                user["id"],
                item_id,
                -amount,
            )
            _grant_inventory_item(
                cursor,
                user["id"],
                reward_item_id,
                1,
                "Ghép Mảnh",
            )
            reward_definition = INVENTORY_ITEMS[reward_item_id]
            result = {
                "message": f"Ghép thành công! Bạn nhận được {reward_definition['name']}.",
                "reward": {
                    "id": reward_item_id,
                    "kind": "fragment",
                    "name": reward_definition["name"],
                    "image": reward_definition["image"],
                    "amount": 1,
                },
                "wallet": {
                    "gold": int(updated_wallet.Gold),
                    "gems": int(updated_wallet.Gems),
                },
                "inventory": _inventory_state(cursor, user["id"]),
            }
            _store_action_response(
                cursor, user["id"], request_id, "merge_fragments", result
            )
            connection.commit()
    except ActionRequestConflict as error:
        return jsonify(error=str(error)), 409
    except (AuthConfigurationError, ValueError) as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    return jsonify(result)


@app.post("/api/inventory/use")
def api_inventory_use():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    data = _request_data()
    item_id = data.get("item_id")
    quantity = data.get("quantity")
    request_id = _request_id(data)
    if (
        item_id != "exp"
        or not isinstance(quantity, int)
        or isinstance(quantity, bool)
        or quantity < 1
        or quantity > 1000
        or not request_id
    ):
        return jsonify(error="Vật phẩm, số lượng hoặc mã giao dịch không hợp lệ."), 400

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            cursor.execute(
                "SELECT Id FROM dbo.Users WITH (UPDLOCK, ROWLOCK) WHERE Id = ?",
                user["id"],
            )
            previous = _previous_action_response(
                cursor, user["id"], request_id, "use_exp"
            )
            if previous is not None:
                connection.commit()
                return jsonify(previous)

            progress = _progress_state(cursor, user["id"])
            if not progress:
                connection.rollback()
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404
            if progress["level"] >= MAX_LEVEL:
                connection.rollback()
                return jsonify(error="Bạn đã đạt cấp tối đa, không thể sử dụng vật phẩm EXP."), 409

            inventory_row = cursor.execute(
                """
                SELECT Quantity FROM dbo.PlayerInventory WITH (UPDLOCK, ROWLOCK)
                WHERE UserId = ? AND ItemId = N'exp'
                """,
                user["id"],
            ).fetchone()
            if not inventory_row or int(inventory_row.Quantity) < quantity:
                connection.rollback()
                return jsonify(error="Bạn không có đủ vật phẩm EXP."), 409

            old_level = progress["level"]
            new_experience, experience_gained, new_level = _experience_after_items(
                progress["experience"], quantity
            )
            cursor.execute(
                "UPDATE dbo.Users SET Experience = ?, Level = ? WHERE Id = ?",
                new_experience,
                new_level,
                user["id"],
            )
            remaining = int(inventory_row.Quantity) - quantity
            if remaining:
                cursor.execute(
                    "UPDATE dbo.PlayerInventory SET Quantity = ? WHERE UserId = ? AND ItemId = N'exp'",
                    remaining,
                    user["id"],
                )
            else:
                cursor.execute(
                    "DELETE FROM dbo.PlayerInventory WHERE UserId = ? AND ItemId = N'exp'",
                    user["id"],
                )
            cursor.execute(
                """
                INSERT INTO dbo.PlayerItemEvents
                    (UserId, ItemId, Quantity, Source, RequestId)
                VALUES (?, N'exp', ?, N'used', ?)
                """,
                user["id"],
                -quantity,
                request_id,
            )
            newly_unlocked = _apply_level_unlocks(
                cursor, user["id"], old_level, new_level
            )
            result = {
                "message": f"Đã sử dụng {quantity} vật phẩm và nhận {experience_gained} EXP.",
                "items_used": quantity,
                "experience_gained": experience_gained,
                "progress": _progress_state(cursor, user["id"]),
                "unlocked_characters": newly_unlocked,
                "inventory": _inventory_state(cursor, user["id"]),
            }
            _store_action_response(
                cursor, user["id"], request_id, "use_exp", result
            )
            connection.commit()
    except ActionRequestConflict as error:
        return jsonify(error=str(error)), 409
    except (AuthConfigurationError, ValueError) as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    return jsonify(result)


@app.get("/api/attendance")
def api_attendance_snapshot():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            snapshot = _attendance_snapshot(connection.cursor(), user["id"])
    except (AuthConfigurationError, ValueError) as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    if not snapshot:
        return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404
    return jsonify(snapshot=snapshot)


@app.post("/api/attendance/heartbeat")
def api_attendance_heartbeat():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            account = cursor.execute(
                "SELECT Id FROM dbo.Users WITH (UPDLOCK, ROWLOCK) WHERE Id = ?",
                user["id"],
            ).fetchone()
            if not account:
                connection.rollback()
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404

            now_utc = datetime.now(timezone.utc)
            _record_online_heartbeat(cursor, user["id"], now_utc)
            snapshot = _attendance_snapshot(
                cursor, user["id"], _business_datetime(now_utc)
            )
            connection.commit()
    except (AuthConfigurationError, ValueError) as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    if not snapshot:
        return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404
    return jsonify(snapshot=snapshot)


@app.post("/api/attendance/claim")
def api_attendance_claim():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    data = _request_data()
    claim_type = data.get("claim_type")
    request_id = _request_id(data)
    if (
        not isinstance(claim_type, str)
        or claim_type not in {"monthly", "makeup", "online"}
        or not request_id
    ):
        return jsonify(error="Yêu cầu điểm danh không hợp lệ."), 400

    makeup_day = data.get("day")
    milestone_minutes = data.get("milestone_minutes")
    if claim_type == "makeup" and (
        not isinstance(makeup_day, int)
        or isinstance(makeup_day, bool)
        or not 1 <= makeup_day <= 31
    ):
        return jsonify(error="Ngày cần điểm danh bù không hợp lệ."), 400
    if claim_type == "online" and (
        not isinstance(milestone_minutes, int)
        or isinstance(milestone_minutes, bool)
        or milestone_minutes
        not in {milestone["minutes"] for milestone in ONLINE_ATTENDANCE_MILESTONES}
    ):
        return jsonify(error="Mốc điểm danh online không hợp lệ."), 400

    action = f"attendance_{claim_type}"
    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            account = cursor.execute(
                "SELECT Id FROM dbo.Users WITH (UPDLOCK, ROWLOCK) WHERE Id = ?",
                user["id"],
            ).fetchone()
            if not account:
                connection.rollback()
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404

            previous = _previous_action_response(
                cursor, user["id"], request_id, action
            )
            if previous is not None:
                connection.commit()
                return jsonify(previous)

            transaction_now = datetime.now(timezone.utc)
            business_now = _business_datetime(transaction_now)
            today = business_now.date()
            claim_date = today
            rewards = []
            reward_key = "monthly"
            is_makeup = False
            makeup_gem_cost = 0
            online_seconds = None

            if claim_type == "monthly":
                reward = _monthly_attendance_reward(today.day)
                existing = cursor.execute(
                    """
                    SELECT 1 FROM dbo.PlayerAttendanceClaims
                    WHERE UserId = ? AND BusinessDate = ?
                        AND ClaimType = N'monthly' AND RewardKey = N'monthly'
                    """,
                    user["id"],
                    today,
                ).fetchone()
                if existing:
                    connection.rollback()
                    return jsonify(error="Bạn đã điểm danh hôm nay rồi!"), 409
                rewards = [(reward["kind"], reward["amount"])]

            elif claim_type == "makeup":
                try:
                    missed_day = date(today.year, today.month, makeup_day)
                except ValueError:
                    connection.rollback()
                    return jsonify(error="Ngày cần điểm danh bù không tồn tại."), 400
                if missed_day >= today:
                    connection.rollback()
                    return jsonify(error="Chỉ có thể điểm danh bù ngày đã qua trong tháng này."), 400

                existing = cursor.execute(
                    """
                    SELECT 1 FROM dbo.PlayerAttendanceClaims
                    WHERE UserId = ? AND BusinessDate = ?
                        AND ClaimType = N'monthly' AND RewardKey = N'monthly'
                    """,
                    user["id"],
                    missed_day,
                ).fetchone()
                if existing:
                    connection.rollback()
                    return jsonify(error="Phần thưởng ngày này đã được nhận."), 409

                month_start = date(today.year, today.month, 1)
                next_month = (
                    date(today.year + 1, 1, 1)
                    if today.month == 12
                    else date(today.year, today.month + 1, 1)
                )
                makeup_count = cursor.execute(
                    """
                    SELECT COUNT(*) AS MakeupCount
                    FROM dbo.PlayerAttendanceClaims
                    WHERE UserId = ? AND ClaimType = N'monthly'
                        AND IsMakeup = 1 AND BusinessDate >= ? AND BusinessDate < ?
                    """,
                    user["id"],
                    month_start,
                    next_month,
                ).fetchone().MakeupCount
                makeup_gem_cost = _makeup_attendance_cost(int(makeup_count))
                wallet = cursor.execute(
                    "SELECT Gems FROM dbo.Users WHERE Id = ?",
                    user["id"],
                ).fetchone()
                if not wallet or int(wallet.Gems) < makeup_gem_cost:
                    connection.rollback()
                    return jsonify(error="Bạn không đủ gem để điểm danh bù."), 409
                cursor.execute(
                    "UPDATE dbo.Users SET Gems = Gems - ? WHERE Id = ?",
                    makeup_gem_cost,
                    user["id"],
                )
                reward = _monthly_attendance_reward(missed_day.day)
                rewards = [(reward["kind"], reward["amount"])]
                claim_date = missed_day
                is_makeup = True

            else:
                _record_online_heartbeat(cursor, user["id"], transaction_now)
                online_row = cursor.execute(
                    """
                    SELECT OnlineSeconds FROM dbo.PlayerOnlinePresence
                    WHERE UserId = ? AND BusinessDate = ?
                    """,
                    user["id"],
                    today,
                ).fetchone()
                online_seconds = int(online_row.OnlineSeconds) if online_row else 0
                milestone = next(
                    entry
                    for entry in ONLINE_ATTENDANCE_MILESTONES
                    if entry["minutes"] == milestone_minutes
                )
                if online_seconds < milestone_minutes * 60:
                    connection.rollback()
                    return jsonify(error="Bạn chưa đủ thời gian online để nhận thưởng này."), 409
                existing = cursor.execute(
                    """
                    SELECT 1 FROM dbo.PlayerAttendanceClaims
                    WHERE UserId = ? AND BusinessDate = ?
                        AND ClaimType = N'online' AND RewardKey = ?
                    """,
                    user["id"],
                    today,
                    str(milestone_minutes),
                ).fetchone()
                if existing:
                    connection.rollback()
                    return jsonify(error="Phần thưởng online này đã được nhận."), 409
                reward_key = str(milestone_minutes)
                rewards = list(milestone["rewards"])

            granted_rewards = _apply_attendance_rewards(
                cursor,
                user["id"],
                rewards,
                f"attendance_{claim_type}",
                request_id,
            )
            cursor.execute(
                """
                INSERT INTO dbo.PlayerAttendanceClaims
                    (UserId, BusinessDate, ClaimType, RewardKey, IsMakeup,
                        MakeupGemCost, OnlineSeconds, RewardJson)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                user["id"],
                claim_date,
                "online" if claim_type == "online" else "monthly",
                reward_key,
                is_makeup,
                makeup_gem_cost,
                online_seconds,
                json.dumps(granted_rewards, ensure_ascii=False),
            )
            if claim_type in {"monthly", "makeup"}:
                _record_mission_event(
                    cursor,
                    user["id"],
                    f"attendance:{today.isoformat()}",
                    "attendance",
                    1,
                    today,
                )
            wallet = cursor.execute(
                "SELECT Gold, Gems FROM dbo.Users WHERE Id = ?",
                user["id"],
            ).fetchone()
            snapshot = _attendance_snapshot(cursor, user["id"], business_now)
            result = {
                "message": (
                    "Điểm danh bù thành công!"
                    if is_makeup
                    else "Đã nhận phần thưởng điểm danh!"
                ),
                "claim": {
                    "type": claim_type,
                    "business_date": claim_date.isoformat(),
                    "is_makeup": is_makeup,
                    "makeup_gem_cost": makeup_gem_cost,
                    "milestone_minutes": milestone_minutes
                    if claim_type == "online"
                    else None,
                    "online_seconds": online_seconds,
                },
                "rewards": granted_rewards,
                "wallet": {"gold": int(wallet.Gold), "gems": int(wallet.Gems)},
                "snapshot": snapshot,
            }
            _store_action_response(
                cursor, user["id"], request_id, action, result
            )
            connection.commit()
    except ActionRequestConflict as error:
        return jsonify(error=str(error)), 409
    except (AuthConfigurationError, ValueError) as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    return jsonify(result)


@app.get("/api/mailbox")
def api_mailbox_list():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            snapshot = _mailbox_snapshot(cursor, user["id"])
            connection.commit()
    except AuthConfigurationError as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    return jsonify(snapshot)


@app.post("/api/mailbox/read-all")
def api_mailbox_read_all():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            cursor.execute(
                """
                UPDATE dbo.PlayerMailbox
                SET IsRead = 1,
                    ReadAtUtc = COALESCE(ReadAtUtc, SYSUTCDATETIME())
                WHERE UserId = ? AND IsRead = 0
                """,
                user["id"],
            )
            snapshot = _mailbox_snapshot(cursor, user["id"])
            connection.commit()
    except AuthConfigurationError as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    return jsonify(snapshot)


@app.post("/api/mailbox/<int:mail_id>/read")
def api_mailbox_read(mail_id):
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            cursor.execute(
                """
                UPDATE dbo.PlayerMailbox
                SET IsRead = 1,
                    ReadAtUtc = COALESCE(ReadAtUtc, SYSUTCDATETIME())
                WHERE Id = ? AND UserId = ?
                """,
                mail_id,
                user["id"],
            )
            snapshot = _mailbox_snapshot(cursor, user["id"])
            connection.commit()
    except AuthConfigurationError as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    return jsonify(snapshot)


@app.post("/api/mailbox/<int:mail_id>/claim")
def api_mailbox_claim(mail_id):
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            row = cursor.execute(
                """
                SELECT Id, Title, RewardsJson, IsClaimed
                FROM dbo.PlayerMailbox
                WHERE Id = ? AND UserId = ?
                """,
                mail_id,
                user["id"],
            ).fetchone()
            if not row:
                return jsonify(error="Không tìm thấy thư này."), 404
            if row.IsClaimed:
                return jsonify(error="Phần thưởng của thư này đã được nhận."), 409

            reward_pairs = _mailbox_reward_pairs(row.RewardsJson)
            claim_req_id = str(
                uuid.uuid5(
                    uuid.NAMESPACE_URL,
                    f"mailbox-claim:{user['id']}:{mail_id}",
                )
            )
            granted_rewards = _apply_attendance_rewards(
                cursor,
                user["id"],
                reward_pairs,
                "mailbox_claim",
                claim_req_id,
            )
            cursor.execute(
                """
                UPDATE dbo.PlayerMailbox
                SET IsRead = 1,
                    IsClaimed = 1,
                    ReadAtUtc = COALESCE(ReadAtUtc, SYSUTCDATETIME()),
                    ClaimedAtUtc = COALESCE(ClaimedAtUtc, SYSUTCDATETIME())
                WHERE Id = ? AND UserId = ?
                """,
                mail_id,
                user["id"],
            )
            wallet = cursor.execute(
                "SELECT Gold, Gems FROM dbo.Users WHERE Id = ?",
                user["id"],
            ).fetchone()
            snapshot = _mailbox_snapshot(cursor, user["id"])
            connection.commit()
    except AuthConfigurationError as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    return jsonify(
        {
            "rewards": granted_rewards,
            "wallet": {"gold": int(wallet.Gold), "gems": int(wallet.Gems)},
            "snapshot": snapshot,
        }
    )


@app.post("/api/mailbox/claim-all")
def api_mailbox_claim_all():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            rows = cursor.execute(
                """
                SELECT Id, RewardsJson
                FROM dbo.PlayerMailbox
                WHERE UserId = ? AND IsClaimed = 0
                ORDER BY Id ASC
                """,
                user["id"],
            ).fetchall()
            if not rows:
                return jsonify(error="Không có thư nào chưa nhận thưởng."), 409

            all_granted = []
            for row in rows:
                reward_pairs = _mailbox_reward_pairs(row.RewardsJson)
                claim_req_id = str(
                    uuid.uuid5(
                        uuid.NAMESPACE_URL,
                        f"mailbox-claim:{user['id']}:{int(row.Id)}",
                    )
                )
                all_granted.extend(
                    _apply_attendance_rewards(
                        cursor,
                        user["id"],
                        reward_pairs,
                        "mailbox_claim",
                        claim_req_id,
                    )
                )
            cursor.execute(
                """
                UPDATE dbo.PlayerMailbox
                SET IsRead = 1,
                    IsClaimed = 1,
                    ReadAtUtc = COALESCE(ReadAtUtc, SYSUTCDATETIME()),
                    ClaimedAtUtc = COALESCE(ClaimedAtUtc, SYSUTCDATETIME())
                WHERE UserId = ? AND IsClaimed = 0
                """,
                user["id"],
            )
            wallet = cursor.execute(
                "SELECT Gold, Gems FROM dbo.Users WHERE Id = ?",
                user["id"],
            ).fetchone()
            snapshot = _mailbox_snapshot(cursor, user["id"])
            connection.commit()
    except AuthConfigurationError as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    return jsonify(
        {
            "rewards": _merge_mailbox_rewards(all_granted),
            "claimed_count": len(rows),
            "wallet": {"gold": int(wallet.Gold), "gems": int(wallet.Gems)},
            "snapshot": snapshot,
        }
    )


@app.delete("/api/mailbox/clear-all")
def api_mailbox_clear_all():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            cursor.execute(
                """
                DELETE FROM dbo.PlayerMailbox
                WHERE UserId = ? AND IsClaimed = 1
                """,
                user["id"],
            )
            deleted_count = int(cursor.rowcount or 0)
            snapshot = _mailbox_snapshot(cursor, user["id"])
            connection.commit()
    except AuthConfigurationError as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    return jsonify({"deleted_count": deleted_count, "snapshot": snapshot})


@app.get("/api/wallet")
def api_wallet():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            wallet = connection.cursor().execute(
                "SELECT Gold, Gems FROM dbo.Users WHERE Id = ?",
                user["id"],
            ).fetchone()
    except (AuthConfigurationError, ValueError) as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    if not wallet:
        return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404
    return jsonify(wallet={"gold": int(wallet.Gold), "gems": int(wallet.Gems)})


@app.post("/api/wallet/exchange")
def api_wallet_exchange():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    gems = _request_data().get("gems")
    if (
        not isinstance(gems, int)
        or isinstance(gems, bool)
        or gems not in GEM_EXCHANGE_OPTIONS
    ):
        return jsonify(error="Mức đổi gem không hợp lệ."), 400

    gold = GEM_EXCHANGE_OPTIONS[gems]
    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            wallet = cursor.execute(
                "SELECT Gold, Gems FROM dbo.Users WITH (UPDLOCK, ROWLOCK) WHERE Id = ?",
                user["id"],
            ).fetchone()
            if not wallet:
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404
            if int(wallet.Gems) < gems:
                connection.rollback()
                return jsonify(error="Bạn không có đủ gem để đổi mức này."), 409

            updated_wallet = cursor.execute(
                """
                UPDATE dbo.Users
                SET Gems = Gems - ?, Gold = Gold + ?
                OUTPUT INSERTED.Gold, INSERTED.Gems
                WHERE Id = ?
                """,
                gems,
                gold,
                user["id"],
            ).fetchone()
            connection.commit()
    except (AuthConfigurationError, ValueError) as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    return jsonify(
        message=f"Đã đổi {gems:,} gem lấy {gold:,} vàng.".replace(",", "."),
        exchange={"gems": gems, "gold": gold},
        wallet={"gold": int(updated_wallet.Gold), "gems": int(updated_wallet.Gems)},
    )


@app.get("/api/shop")
def api_shop_state():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            state = _shop_state(connection.cursor(), user["id"])
    except (AuthConfigurationError, ValueError) as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    if not state:
        return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404
    return jsonify(**state)


@app.post("/api/shop/items/rename-card")
def api_shop_purchase_rename_cards():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    data = _request_data()
    try:
        quantity = data.get("quantity")
        total_price = _rename_card_purchase_price(quantity)
    except ValueError as error:
        return jsonify(error=str(error)), 400
    request_id = _request_id(data)
    if not request_id:
        return jsonify(error="Mã giao dịch mua hàng không hợp lệ."), 400

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            wallet = cursor.execute(
                """
                SELECT Gold, Gems FROM dbo.Users WITH (UPDLOCK, ROWLOCK)
                WHERE Id = ?
                """,
                user["id"],
            ).fetchone()
            if not wallet:
                connection.rollback()
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404

            previous = _previous_action_response(
                cursor, user["id"], request_id, "purchase_rename_card"
            )
            if previous is not None:
                connection.commit()
                return jsonify(previous)

            if int(wallet.Gems) < total_price:
                connection.rollback()
                return jsonify(error="Bạn không đủ Gem để mua vật phẩm này."), 409

            existing_item = cursor.execute(
                """
                SELECT Quantity FROM dbo.PlayerInventory WITH (UPDLOCK, ROWLOCK)
                WHERE UserId = ? AND ItemId = N'rename_card'
                """,
                user["id"],
            ).fetchone()
            current_quantity = int(existing_item.Quantity) if existing_item else 0
            if current_quantity > 2147483647 - quantity:
                connection.rollback()
                return jsonify(error="Số lượng Thẻ Đổi Tên vượt giới hạn kho vật phẩm."), 409

            updated_wallet = cursor.execute(
                """
                UPDATE dbo.Users
                SET Gems = Gems - ?
                OUTPUT INSERTED.Gold, INSERTED.Gems
                WHERE Id = ?
                """,
                total_price,
                user["id"],
            ).fetchone()
            _grant_inventory_item(
                cursor,
                user["id"],
                "rename_card",
                quantity,
                "shop_purchase",
                request_id,
            )
            result = {
                "message": "Mua Thẻ Đổi Tên thành công!",
                "item": {
                    "id": "rename_card",
                    "name": INVENTORY_ITEMS["rename_card"]["name"],
                    "quantity": quantity,
                    "unit_price": RENAME_CARD_GEM_PRICE,
                    "total_price": total_price,
                },
                "wallet": {
                    "gold": int(updated_wallet.Gold),
                    "gems": int(updated_wallet.Gems),
                },
                "inventory": _inventory_state(cursor, user["id"]),
            }
            _store_action_response(
                cursor, user["id"], request_id, "purchase_rename_card", result
            )
            connection.commit()
    except ActionRequestConflict as error:
        return jsonify(error=str(error)), 409
    except (AuthConfigurationError, ValueError) as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    return jsonify(result)


@app.post("/api/shop/items/purchase")
def api_shop_purchase_item():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    data = _request_data()
    item_id = data.get("item_id")
    quantity = data.get("quantity", 1)
    catalog = _item_shop_catalog()
    if not isinstance(item_id, str) or item_id not in catalog:
        return jsonify(error="Vật phẩm không tồn tại trong cửa hàng."), 400
    entry = catalog[item_id]
    if (
        not isinstance(quantity, int)
        or isinstance(quantity, bool)
        or quantity <= 0
        or quantity > int(entry["max_quantity"])
    ):
        return jsonify(error="Số lượng mua không hợp lệ."), 400
    request_id = _request_id(data)
    if not request_id:
        return jsonify(error="Mã giao dịch mua hàng không hợp lệ."), 400

    unit_price = int(entry["unit_price"])
    total_price = unit_price * quantity
    currency = entry["currency"]
    max_inventory = int(entry["max_inventory"])
    action_name = "purchase_item"

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            wallet = cursor.execute(
                """
                SELECT Gold, Gems FROM dbo.Users WITH (UPDLOCK, ROWLOCK)
                WHERE Id = ?
                """,
                user["id"],
            ).fetchone()
            if not wallet:
                connection.rollback()
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404

            previous = _previous_action_response(
                cursor, user["id"], request_id, action_name
            )
            if previous is not None:
                connection.commit()
                return jsonify(previous)

            balance = int(wallet.Gold) if currency == "gold" else int(wallet.Gems)
            if balance < total_price:
                connection.rollback()
                label = "Vàng" if currency == "gold" else "Gem"
                return jsonify(error=f"Bạn không đủ {label} để mua vật phẩm này."), 409

            existing_item = cursor.execute(
                """
                SELECT Quantity FROM dbo.PlayerInventory WITH (UPDLOCK, ROWLOCK)
                WHERE UserId = ? AND ItemId = ?
                """,
                user["id"],
                item_id,
            ).fetchone()
            current_quantity = int(existing_item.Quantity) if existing_item else 0
            if current_quantity > max_inventory - quantity:
                connection.rollback()
                return jsonify(
                    error=(
                        f"Bạn đã sở hữu {entry['name']}."
                        if max_inventory == 1
                        else f"Số lượng {entry['name']} vượt giới hạn kho vật phẩm."
                    )
                ), 409

            column = "Gold" if currency == "gold" else "Gems"
            updated_wallet = cursor.execute(
                f"""
                UPDATE dbo.Users
                SET {column} = {column} - ?
                OUTPUT INSERTED.Gold, INSERTED.Gems
                WHERE Id = ?
                """,
                total_price,
                user["id"],
            ).fetchone()
            _grant_inventory_item(
                cursor,
                user["id"],
                item_id,
                quantity,
                "Shop Vật Phẩm",
                request_id,
            )
            result = {
                "message": f"Mua {entry['name']} thành công!",
                "item": {
                    "id": item_id,
                    "name": entry["name"],
                    "image": entry["image"],
                    "quantity": quantity,
                    "unit_price": unit_price,
                    "total_price": total_price,
                    "currency": currency,
                },
                "wallet": {
                    "gold": int(updated_wallet.Gold),
                    "gems": int(updated_wallet.Gems),
                },
                "inventory": _inventory_state(cursor, user["id"]),
            }
            _store_action_response(
                cursor, user["id"], request_id, action_name, result
            )
            connection.commit()
    except ActionRequestConflict as error:
        return jsonify(error=str(error)), 409
    except (AuthConfigurationError, ValueError) as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    return jsonify(result)


@app.post("/api/profile/avatar")
def api_update_selected_avatar():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    data = _request_data()
    raw_avatar_id = data.get("avatar_id")
    avatar_id = (
        raw_avatar_id.strip()
        if isinstance(raw_avatar_id, str) and raw_avatar_id.strip()
        else None
    )
    if avatar_id is not None and avatar_id not in AVATAR_ITEM_IDS:
        return jsonify(error="Ảnh đại diện không hợp lệ."), 400

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            if avatar_id is not None:
                owned = cursor.execute(
                    """
                    SELECT Quantity FROM dbo.PlayerInventory
                    WHERE UserId = ? AND ItemId = ?
                    """,
                    user["id"],
                    avatar_id,
                ).fetchone()
                if not owned or int(owned.Quantity) <= 0:
                    return jsonify(error="Bạn chưa mở khóa ảnh đại diện này."), 403
            cursor.execute(
                "UPDATE dbo.Users SET SelectedAvatarId = ? WHERE Id = ?",
                avatar_id,
                user["id"],
            )
            connection.commit()
    except AuthConfigurationError as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    session["selected_avatar_id"] = avatar_id
    return jsonify(
        message="Đã cập nhật hình đại diện.",
        selected_avatar_id=avatar_id,
    )


@app.post("/api/shop/purchase")
def api_shop_purchase():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    data = _request_data()
    pack_id = data.get("pack_id")
    pack_count = data.get("pack_count")
    request_id = _request_id(data)
    if (
        not isinstance(pack_id, str)
        or pack_id not in SHOP_PACKS
        or SHOP_PACKS[pack_id].get("purchase_mode") == "single_card"
        or not isinstance(pack_count, int)
        or isinstance(pack_count, bool)
        or pack_count not in PACK_COUNTS
        or not request_id
    ):
        return jsonify(error="Gói bài, số lượng mua hoặc mã giao dịch không hợp lệ."), 400

    try:
        _ensure_schema()
        pack = SHOP_PACKS[pack_id]
        pack_cards = _shop_pack_cards(pack)
        if not pack_cards:
            return jsonify(error="Gói bài hiện chưa có dữ liệu lá bài."), 503

        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            wallet = cursor.execute(
                """
                SELECT Gold, Gems, SelectedCharacterId
                FROM dbo.Users WITH (UPDLOCK, ROWLOCK)
                WHERE Id = ?
                """,
                user["id"],
            ).fetchone()
            if not wallet:
                connection.rollback()
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404
            if wallet.SelectedCharacterId not in CHARACTER_IDS:
                connection.rollback()
                return jsonify(error="Bạn cần chọn nhân vật khởi đầu trước khi mua bài."), 409

            previous = _previous_action_response(
                cursor, user["id"], request_id, "purchase_pack"
            )
            if previous is not None:
                connection.commit()
                return jsonify(previous)

            unlocked = cursor.execute(
                """
                SELECT 1 FROM dbo.PlayerCharacters
                WHERE UserId = ? AND CharacterId = ?
                """,
                user["id"],
                pack["unlock_character_id"],
            ).fetchone()
            if not unlocked:
                connection.rollback()
                return jsonify(error="Bạn chưa mở khóa nhân vật sở hữu gói bài này."), 403

            owned = {
                row.CardId: int(row.Quantity)
                for row in cursor.execute(
                    "SELECT CardId, Quantity FROM dbo.PlayerCards WITH (UPDLOCK, HOLDLOCK) WHERE UserId = ?",
                    user["id"],
                ).fetchall()
            }
            pack_drawn = {
                row.CardId: int(row.Quantity)
                for row in cursor.execute(
                    "SELECT CardId, Quantity FROM dbo.PlayerShopPackProgress WITH (UPDLOCK, HOLDLOCK) WHERE UserId = ? AND PackId = ?",
                    user["id"],
                    pack_id,
                ).fetchall()
            }
            try:
                rewards = _choose_pack_rewards(
                    pack_cards,
                    pack_count,
                    owned_quantities=pack_drawn,
                )
            except ShopPackStockExhausted as error:
                connection.rollback()
                return jsonify(error=str(error)), 409

            token_row = cursor.execute(
                """
                SELECT Quantity FROM dbo.PlayerInventory WITH (UPDLOCK, ROWLOCK)
                WHERE UserId = ? AND ItemId = N'character_card'
                """,
                user["id"],
            ).fetchone()
            tokens_available = int(token_row.Quantity) if token_row else 0
            tokens_used, currency, remaining_cost = _pack_payment(
                pack_count,
                tokens_available,
                int(wallet.Gold),
                int(wallet.Gems),
            )
            balance = (
                int(wallet.Gold if currency == "Gold" else wallet.Gems)
                if currency else 0
            )
            if balance < remaining_cost:
                connection.rollback()
                payment_name = "vàng" if currency == "Gold" else "gem"
                return jsonify(
                    error=(
                        f"Bạn có {tokens_available} thẻ, cần thêm "
                        f"{remaining_cost - balance:,} "
                        f"{payment_name} "
                        f"để mua đủ {pack_count} gói."
                    ).replace(",", ".")
                ), 409

            if tokens_used:
                token_remaining = tokens_available - tokens_used
                if token_remaining:
                    cursor.execute(
                        """
                        UPDATE dbo.PlayerInventory SET Quantity = ?
                        WHERE UserId = ? AND ItemId = N'character_card'
                        """,
                        token_remaining,
                        user["id"],
                    )
                else:
                    cursor.execute(
                        """
                        DELETE FROM dbo.PlayerInventory
                        WHERE UserId = ? AND ItemId = N'character_card'
                        """,
                        user["id"],
                    )
                cursor.execute(
                    """
                    INSERT INTO dbo.PlayerItemEvents
                        (UserId, ItemId, Quantity, Source, RequestId)
                    VALUES (?, N'character_card', ?, N'shop_purchase', ?)
                    """,
                    user["id"],
                    -tokens_used,
                    request_id,
                )
            if remaining_cost:
                cursor.execute(
                    f"UPDATE dbo.Users SET {currency} = {currency} - ? WHERE Id = ?",
                    remaining_cost,
                    user["id"],
                )
            for reward in rewards:
                if (
                    owned.get(reward["id"], 0) == 0
                    and _is_new_card_eligible(reward)
                ):
                    cursor.execute(
                        """
                        UPDATE dbo.PlayerNewCards
                        SET IsViewed = 0, CreatedAtUtc = SYSUTCDATETIME(),
                            ViewedAtUtc = NULL
                        WHERE UserId = ? AND CardId = ?;
                        IF @@ROWCOUNT = 0
                            INSERT INTO dbo.PlayerNewCards (UserId, CardId)
                            VALUES (?, ?)
                        """,
                        user["id"],
                        reward["id"],
                        user["id"],
                        reward["id"],
                    )
                result = cursor.execute(
                    "UPDATE dbo.PlayerCards SET Quantity = Quantity + 1 WHERE UserId = ? AND CardId = ?",
                    user["id"],
                    reward["id"],
                )
                if result.rowcount == 0:
                    cursor.execute(
                        "INSERT INTO dbo.PlayerCards (UserId, CardId, Quantity) VALUES (?, ?, 1)",
                        user["id"],
                        reward["id"],
                    )
                owned[reward["id"]] = owned.get(reward["id"], 0) + 1
                progress_result = cursor.execute(
                    "UPDATE dbo.PlayerShopPackProgress SET Quantity = Quantity + 1 WHERE UserId = ? AND PackId = ? AND CardId = ?",
                    user["id"],
                    pack_id,
                    reward["id"],
                )
                if progress_result.rowcount == 0:
                    cursor.execute(
                        "INSERT INTO dbo.PlayerShopPackProgress (UserId, PackId, CardId, Quantity) VALUES (?, ?, ?, 1)",
                        user["id"],
                        pack_id,
                        reward["id"],
                    )

            _record_mission_event(
                cursor,
                user["id"],
                f"purchase:{request_id}",
                "pack_purchase",
                pack_count,
                _business_datetime().date(),
            )
            state = _shop_state(cursor, user["id"])
            updated_pack = next(item for item in state["packs"] if item["id"] == pack_id)
            reward_cards = {card["id"]: card for card in updated_pack["cards"]}
            result = {
                "message": "Đã mở " + str(pack_count) + " gói bài.",
                "rewards": [reward_cards[card["id"]] for card in rewards],
                "tokens_used": tokens_used,
                "currency_used": currency.lower() if remaining_cost else None,
                "currency_spent": remaining_cost,
                **state,
            }
            _store_action_response(
                cursor, user["id"], request_id, "purchase_pack", result
            )
            connection.commit()

    except ActionRequestConflict as error:
        return jsonify(error=str(error)), 409
    except (AuthConfigurationError, ValueError) as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    return jsonify(result)


@app.post("/api/shop/redeem-card")
def api_shop_redeem_card():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    data = _request_data()
    card_id = data.get("card_id")
    request_id = _request_id(data)
    if not isinstance(card_id, str) or not card_id.strip() or not request_id:
        return jsonify(error="Lá bài hoặc mã giao dịch không hợp lệ."), 400
    card_id = card_id.strip()

    try:
        pack = SHOP_PACKS[GOD_PACK_ID]
        card = next(
            (
                item for item in _shop_pack_cards(pack)
                if str(item.get("id")) == card_id
            ),
            None,
        )
        if not card:
            return jsonify(error="Lá bài không thuộc Gói Bài Thần."), 404
        if (
            card.get("maxCopies") != 1
            or card.get("rarity") not in pack.get("prices_by_rarity", {})
        ):
            app.logger.error(
                "God pack card %s has an unsupported rarity or copy limit.",
                card_id,
            )
            return jsonify(error="Dữ liệu lá bài trong gói không hợp lệ."), 503
        price_item_id, price = _shop_pack_card_price(pack, card)
    except (OSError, json.JSONDecodeError) as error:
        app.logger.error("Could not load card catalog for god pack: %s", error)
        return jsonify(error="Không thể tải dữ liệu bài."), 503
    except (AuthConfigurationError, ValueError) as error:
        return jsonify(error=str(error)), 503

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            account = cursor.execute(
                "SELECT Id FROM dbo.Users WITH (UPDLOCK, ROWLOCK) WHERE Id = ?",
                user["id"],
            ).fetchone()
            if not account:
                connection.rollback()
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404

            previous = _previous_action_response(
                cursor, user["id"], request_id, "redeem_god_pack_card"
            )
            if previous is not None:
                connection.commit()
                return jsonify(previous)

            owned_row = cursor.execute(
                """
                SELECT Quantity FROM dbo.PlayerCards WITH (UPDLOCK, HOLDLOCK)
                WHERE UserId = ? AND CardId = ?
                """,
                user["id"],
                card_id,
            ).fetchone()
            if owned_row:
                connection.rollback()
                return jsonify(error="Bạn đã sở hữu lá bài này; mỗi lá chỉ được lấy một bản."), 409

            fragment_row = cursor.execute(
                """
                SELECT Quantity FROM dbo.PlayerInventory WITH (UPDLOCK, ROWLOCK)
                WHERE UserId = ? AND ItemId = ?
                """,
                user["id"],
                price_item_id,
            ).fetchone()
            available_fragments = int(fragment_row.Quantity) if fragment_row else 0
            if available_fragments < price:
                connection.rollback()
                return jsonify(
                    error=(
                        f"Bạn cần {price} "
                        f"{INVENTORY_ITEMS[price_item_id]['name']} để đổi lá bài này."
                    )
                ), 409

            remaining_fragments = available_fragments - price
            if remaining_fragments:
                cursor.execute(
                    """
                    UPDATE dbo.PlayerInventory SET Quantity = ?
                    WHERE UserId = ? AND ItemId = ?
                    """,
                    remaining_fragments,
                    user["id"],
                    price_item_id,
                )
            else:
                cursor.execute(
                    "DELETE FROM dbo.PlayerInventory WHERE UserId = ? AND ItemId = ?",
                    user["id"],
                    price_item_id,
                )
            cursor.execute(
                """
                INSERT INTO dbo.PlayerItemEvents
                    (UserId, ItemId, Quantity, Source, RequestId)
                VALUES (?, ?, ?, N'Gói Bài Thần', ?)
                """,
                user["id"],
                price_item_id,
                -price,
                request_id,
            )
            cursor.execute(
                """
                UPDATE dbo.PlayerNewCards
                SET IsViewed = 0, CreatedAtUtc = SYSUTCDATETIME(),
                    ViewedAtUtc = NULL
                WHERE UserId = ? AND CardId = ?;
                IF @@ROWCOUNT = 0
                    INSERT INTO dbo.PlayerNewCards (UserId, CardId)
                    VALUES (?, ?)
                """,
                user["id"],
                card_id,
                user["id"],
                card_id,
            )
            cursor.execute(
                "INSERT INTO dbo.PlayerCards (UserId, CardId, Quantity) VALUES (?, ?, 1)",
                user["id"],
                card_id,
            )

            state = _shop_state(cursor, user["id"])
            if not state:
                connection.rollback()
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404
            result = {
                **state,
                "message": f"Đổi thành công {card['name']}.",
                "redeemed_card_id": card_id,
            }
            _store_action_response(
                cursor, user["id"], request_id, "redeem_god_pack_card", result
            )
            connection.commit()
    except ActionRequestConflict as error:
        return jsonify(error=str(error)), 409
    except (AuthConfigurationError, ValueError) as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    return jsonify(result)


@app.post("/api/shop/reset")
def api_shop_reset():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    pack_id = _request_data().get("pack_id")
    if (
        not isinstance(pack_id, str)
        or pack_id not in SHOP_PACKS
        or not SHOP_PACKS[pack_id].get("resettable", True)
    ):
        return jsonify(error="Gói bài cần tạo lại không hợp lệ."), 400

    try:
        _ensure_schema()
        pack_cards = _shop_pack_cards(SHOP_PACKS[pack_id])
        if not pack_cards:
            return jsonify(error="Gói bài hiện chưa có dữ liệu lá bài."), 503

        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            cursor.execute(
                "DELETE FROM dbo.PlayerShopPackProgress WHERE UserId = ? AND PackId = ?",
                user["id"],
                pack_id,
            )
            state = _shop_state(cursor, user["id"])
            if not state:
                connection.rollback()
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404
            connection.commit()
    except (AuthConfigurationError, ValueError) as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    return jsonify(message="Đã tạo lại gói bài.", **state)


@app.get("/api/game/load-progress")
def api_game_load_progress():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    def report(progress, status):
        return f"data: {json.dumps({'progress': progress, 'status': status}, ensure_ascii=False)}\n\n"

    def stream_progress():
        yield report(5, "Đang xác nhận tài khoản...")
        try:
            _ensure_schema()
            with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
                yield report(55, "Đã kết nối máy chủ, đang tải hồ sơ...")
                row = connection.cursor().execute(
                    "SELECT Id, Username, PlayerName FROM dbo.Users WHERE Id = ?",
                    user["id"],
                ).fetchone()
                if not row:
                    yield f"data: {json.dumps({'error': 'Không tìm thấy tài khoản. Vui lòng đăng nhập lại.'}, ensure_ascii=False)}\n\n"
                    return
                yield report(90, "Đang chuẩn bị dữ liệu vào game...")
                loaded_user = {
                    "id": int(row.Id),
                    "username": row.Username,
                    "player_name": row.PlayerName,
                }
            yield f"data: {json.dumps({'progress': 100, 'status': 'Máy chủ đã sẵn sàng.', 'user': loaded_user}, ensure_ascii=False)}\n\n"
        except AuthConfigurationError as error:
            app.logger.error("Game bootstrap configuration failed: %s", error)
            yield f"data: {json.dumps({'error': str(error)}, ensure_ascii=False)}\n\n"
        except pyodbc.Error as error:
            app.logger.exception("Game bootstrap could not load data from SQL Server.")
            yield f"data: {json.dumps({'error': 'Không tải được dữ liệu từ SQL Server. Hãy thử lại.'}, ensure_ascii=False)}\n\n"

    return Response(
        stream_with_context(stream_progress()),
        mimetype="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.post("/api/register")
def api_register():
    data = _request_data()
    raw_username = data.get("username", "")
    raw_email = data.get("email", "")
    password = data.get("password", "")
    confirmation = data.get("confirmation", "")

    if not isinstance(raw_username, str):
        return jsonify(error="Vui lòng nhập tên tài khoản hợp lệ."), 400
    if not isinstance(raw_email, str):
        return jsonify(error="Vui lòng nhập địa chỉ email hợp lệ."), 400
    username = raw_username.strip()
    email = raw_email.strip().lower()
    if not USERNAME_PATTERN.fullmatch(username):
        return jsonify(error="Tên tài khoản cần dài 3–24 ký tự, chỉ gồm chữ, số, dấu chấm, gạch dưới hoặc gạch ngang."), 400
    if len(email) > 254 or not EMAIL_PATTERN.fullmatch(email):
        return jsonify(error="Vui lòng nhập địa chỉ email hợp lệ."), 400
    if not isinstance(password, str) or len(password) < 8 or len(password) > 128:
        return jsonify(error="Mật khẩu cần có từ 8 đến 128 ký tự."), 400
    if password != confirmation:
        return jsonify(error="Mật khẩu xác nhận không khớp."), 400

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            cursor.execute(
                "SELECT Username, Email FROM dbo.Users WHERE Username = ? OR Email = ?",
                username,
                email,
            )
            existing = cursor.fetchone()
            if existing:
                if existing.Username.casefold() == username.casefold():
                    return jsonify(error="Tên tài khoản đã được sử dụng."), 409
                return jsonify(error="Email đã được sử dụng."), 409

            cursor.execute(
                "INSERT INTO dbo.Users (Username, PlayerName, Email, PasswordHash) VALUES (?, ?, ?, ?)",
                username,
                username,
                email,
                generate_password_hash(password),
            )
            created_user = cursor.execute(
                "SELECT Id FROM dbo.Users WHERE Username = ?",
                username,
            ).fetchone()
            if created_user:
                _ensure_starter_deck_slot(cursor, int(created_user.Id))
            connection.commit()
    except AuthConfigurationError as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    return jsonify(message="Đăng ký thành công. Hãy đăng nhập bằng tài khoản vừa tạo."), 201


@app.post("/api/login")
def api_login():
    data = _request_data()
    username = data.get("username", "")
    password = data.get("password", "")
    if not isinstance(username, str) or not username.strip() or not isinstance(password, str) or not password:
        return jsonify(error="Nhập tên tài khoản và mật khẩu."), 400
    username = username.strip()

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            row = connection.cursor().execute(
                """
                SELECT Id, Username, PlayerName, PasswordHash, SelectedCharacterId, SelectedAvatarId
                FROM dbo.Users
                WHERE Username = ?
                """,
                username,
            ).fetchone()
    except AuthConfigurationError as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    if not row or not check_password_hash(row.PasswordHash, password):
        return jsonify(error="Tên tài khoản hoặc mật khẩu không đúng."), 401

    try:
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            account = cursor.execute(
                "SELECT Id FROM dbo.Users WITH (UPDLOCK, ROWLOCK) WHERE Id = ?",
                int(row.Id),
            ).fetchone()
            if not account:
                connection.rollback()
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404
            business_date = _business_datetime().date()
            _record_mission_event(
                cursor,
                int(row.Id),
                f"login:{business_date.isoformat()}",
                "login",
                1,
                business_date,
            )
            connection.commit()
    except pyodbc.Error as error:
        return _database_error(error)

    session.clear()
    session["user_id"] = int(row.Id)
    session["username"] = row.Username
    session["player_name"] = row.PlayerName
    selected_avatar_id = (
        row.SelectedAvatarId
        if row.SelectedAvatarId in AVATAR_ITEM_IDS
        else None
    )
    session["selected_character_id"] = row.SelectedCharacterId
    session["selected_avatar_id"] = selected_avatar_id
    session["app_instance_id"] = _app_instance_id
    return jsonify(
        message="Đăng nhập thành công.",
        user={
            "id": int(row.Id),
            "username": row.Username,
            "player_name": row.PlayerName,
            "selected_character_id": row.SelectedCharacterId,
            "selected_avatar_id": selected_avatar_id,
        },
    )


@app.post("/api/profile/character")
def api_update_selected_character():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    character_id = _request_data().get("character_id")
    if not isinstance(character_id, str) or character_id not in CHARACTER_IDS:
        return jsonify(error="Nhân vật được chọn không hợp lệ."), 400

    welcome_gift_sent = False
    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            row = cursor.execute(
                """
                SELECT SelectedCharacterId FROM dbo.Users WITH (UPDLOCK, ROWLOCK)
                WHERE Id = ?
                """,
                user["id"],
            ).fetchone()
            if not row:
                connection.rollback()
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404
            if row.SelectedCharacterId is None:
                if character_id not in STARTER_CHARACTER_IDS:
                    connection.rollback()
                    return jsonify(error="Nhân vật khởi đầu được chọn không hợp lệ."), 400
                cursor.execute(
                    """
                    IF NOT EXISTS (
                        SELECT 1 FROM dbo.PlayerCharacters
                        WHERE UserId = ? AND CharacterId = ?
                    )
                        INSERT INTO dbo.PlayerCharacters
                            (UserId, CharacterId, UnlockedAtLevel)
                        VALUES (?, ?, 1)
                    """,
                    user["id"],
                    character_id,
                    user["id"],
                    character_id,
                )
                user_progress = _progress_state(cursor, user["id"])
                if user_progress:
                    cursor.execute(
                        "UPDATE dbo.Users SET SelectedCharacterId = ? WHERE Id = ?",
                        character_id,
                        user["id"],
                    )
                    _apply_level_unlocks(
                        cursor, user["id"], 1, user_progress["level"]
                    )
                welcome_gift_sent = _insert_mailbox_mail(
                    cursor,
                    user["id"],
                    title="Quà cho người mới bắt đầu",
                    body="Chúc mừng bạn đã gia nhập thế giới Đấu Bài Ma Thuật! Hãy nhận phần quà khởi đầu bên dưới để nhanh chóng xây dựng bộ bài đầu tiên và sẵn sàng thi đấu.",
                    reward_pairs=(
                        ("gold", 50000),
                        ("gems", 1000),
                        ("character_card", 20),
                        ("exp", 100),
                    ),
                    category="system",
                    source_key=f"starter_welcome:{user['id']}",
                )
            else:
                unlocked = cursor.execute(
                    """
                    SELECT 1 FROM dbo.PlayerCharacters
                    WHERE UserId = ? AND CharacterId = ?
                    """,
                    user["id"],
                    character_id,
                ).fetchone()
                if not unlocked:
                    connection.rollback()
                    return jsonify(error="Bạn chưa mở khóa nhân vật này."), 403
            cursor.execute(
                "UPDATE dbo.Users SET SelectedCharacterId = ? WHERE Id = ?",
                character_id,
                user["id"],
            )
            connection.commit()
            unlocked = _unlocked_character_ids(cursor, user["id"])
            starter_id = _starter_character_id(cursor, user["id"], character_id)
    except AuthConfigurationError as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    session["selected_character_id"] = character_id
    return jsonify(
        message="Đã lưu nhân vật đại diện.",
        selected_character_id=character_id,
        unlocked_characters=unlocked,
        character_unlock_levels=_character_unlock_levels(starter_id),
        welcome_gift_sent=welcome_gift_sent,
    )


@app.post("/api/profile/player-name")
def api_update_player_name():
    user = _current_user()
    if not user:
        return jsonify(error="Phiên đăng nhập không còn hợp lệ."), 401

    data = _request_data()
    try:
        player_name = _validated_player_name(data.get("player_name"))
    except ValueError as error:
        return jsonify(error=str(error)), 400

    request_id = _request_id(data)
    if not request_id:
        return jsonify(error="Mã giao dịch đổi tên không hợp lệ."), 400

    try:
        _ensure_schema()
        with pyodbc.connect(_connection_string(DATABASE_NAME), timeout=5) as connection:
            cursor = connection.cursor()
            account = cursor.execute(
                """
                SELECT PlayerName, SuccessfulRenameCount
                FROM dbo.Users WITH (UPDLOCK, ROWLOCK)
                WHERE Id = ?
                """,
                user["id"],
            ).fetchone()
            if not account:
                connection.rollback()
                return jsonify(error="Không tìm thấy tài khoản. Vui lòng đăng nhập lại."), 404

            previous = _previous_action_response(
                cursor, user["id"], request_id, "rename_player_name"
            )
            if previous is not None:
                connection.commit()
                session["player_name"] = previous["player_name"]
                return jsonify(previous)

            if account.PlayerName == player_name:
                connection.rollback()
                return jsonify(error="Tên mới phải khác tên người chơi hiện tại."), 400

            successful_rename_count = int(account.SuccessfulRenameCount)
            required_cards = _rename_card_cost(successful_rename_count)
            inventory = cursor.execute(
                """
                SELECT Quantity FROM dbo.PlayerInventory WITH (UPDLOCK, ROWLOCK)
                WHERE UserId = ? AND ItemId = N'rename_card'
                """,
                user["id"],
            ).fetchone()
            current_cards = int(inventory.Quantity) if inventory else 0
            if current_cards < required_cards:
                connection.rollback()
                return jsonify(
                    error=f"Không đủ Thẻ Đổi Tên. Bạn cần {required_cards} thẻ nhưng hiện có {current_cards} thẻ."
                ), 409

            if required_cards:
                remaining_cards = current_cards - required_cards
                if remaining_cards:
                    cursor.execute(
                        """
                        UPDATE dbo.PlayerInventory SET Quantity = ?
                        WHERE UserId = ? AND ItemId = N'rename_card'
                        """,
                        remaining_cards,
                        user["id"],
                    )
                else:
                    cursor.execute(
                        """
                        DELETE FROM dbo.PlayerInventory
                        WHERE UserId = ? AND ItemId = N'rename_card'
                        """,
                        user["id"],
                    )
                cursor.execute(
                    """
                    INSERT INTO dbo.PlayerItemEvents
                        (UserId, ItemId, Quantity, Source, RequestId)
                    VALUES (?, N'rename_card', ?, N'used', ?)
                    """,
                    user["id"],
                    -required_cards,
                    request_id,
                )

            update = cursor.execute(
                """
                UPDATE dbo.Users
                SET PlayerName = ?, SuccessfulRenameCount = SuccessfulRenameCount + 1
                WHERE Id = ?
                """,
                player_name,
                user["id"],
            )
            if update.rowcount != 1:
                connection.rollback()
                return jsonify(error="Không thể cập nhật dữ liệu người chơi."), 500

            inventory_state = _inventory_state(cursor, user["id"])
            updated_count = successful_rename_count + 1
            message = (
                "Đổi tên lần đầu thành công! Bạn không cần sử dụng Thẻ Đổi Tên."
                if required_cards == 0
                else "Đổi tên thành công! Tên người chơi mới của bạn đã được cập nhật."
            )
            result = {
                "message": message,
                "player_name": player_name,
                "successful_rename_count": updated_count,
                "required_cards": _rename_card_cost(updated_count),
                "rename_card_count": max(0, current_cards - required_cards),
                "inventory": inventory_state,
            }
            _store_action_response(
                cursor, user["id"], request_id, "rename_player_name", result
            )
            connection.commit()
    except ActionRequestConflict as error:
        return jsonify(error=str(error)), 409
    except AuthConfigurationError as error:
        return jsonify(error=str(error)), 503
    except pyodbc.Error as error:
        return _database_error(error)

    session["player_name"] = player_name
    return jsonify(result)


@app.post("/api/logout")
def api_logout():
    session.clear()
    return jsonify(message="Đã đăng xuất.")


if __name__ == "__main__":
    try:
        _ensure_schema()
    except (AuthConfigurationError, pyodbc.Error):
        app.logger.exception("Could not initialize SQL Server database %s.", DATABASE_NAME)
        raise SystemExit(1)
    app.logger.info(
        "Connected to SQL Server %s using %s authentication; database %s is ready.",
        os.environ.get("SQL_SERVER", r".\SQLEXPRESS"),
        os.environ.get("SQL_AUTH_MODE", "windows"),
        DATABASE_NAME,
    )
    host = os.environ.get("HOST", "0.0.0.0")
    app.run(host=host, port=int(os.environ.get("PORT", "5000")), debug=False)
