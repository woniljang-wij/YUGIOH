"""Card-ID keyed implementations of effects currently supported by the duel UI."""

from __future__ import annotations

import random
from copy import deepcopy
from collections.abc import Callable, Mapping
from typing import Any
from uuid import uuid4

from .duel_engine import (
    DuelEffectEngine,
    DuelRuleError,
    EffectContext,
    EffectDefinition,
    EffectRegistry,
    SKILLED_MAGICIAN_TARGETS,
    add_stat_modifier,
    apply_slifer_thunderforce,
    assign_field_summon_seq,
    change_life_points,
    check_win_by_exodia as _engine_check_win_by_exodia,
    CRUSH_CARD_VIRUS_GY_LOCK,
    CLONE_DRAGON_ID,
    NIBELUNGS_RING_ID,
    current_stats,
    destroy_card,
    draw_cards,
    find_card,
    has_face_up_jinzo,
    is_ai_controlled,
    is_enemy_nibelungs_ring,
    is_equipped_with_nibelungs_ring,
    is_own_nibelungs_ring,
    is_protected_from_harmful_effect,
    move_card,
    negate_chain_link,
    monster_effects_are_negated,
    opponent_of,
    record_grave_reveal_event,
    QUICK_SPELL_IDS,
    trap_effect_is_negated,
    try_negate_opponent_effect_with_lacooda,
    is_dragon_card as _is_dragon,
)


MAIN_PHASES = frozenset({"main1", "main2"})
GANDORA_ID = "m-gandora-the-dragon-of-destruction"
VALKYRION_ID = "m-valkyrion-the-magna-warrior"
CHAOS_EMPEROR_ID = "m-chaos-emperor-dragon-envoy-of-the-end"
CHAOS_LEVIANEER_ID = "m-chaos-dragon-levianeer"
CRASS_CLOWN_ID = "m-crass-clown"
KURIBOH_ID = "m-kuriboh"
ELECTROMAGNETIC_TURTLE_ID = "m-electromagnetic-turtle"
CLONING_TRAP_ID = "t-cloning"
TRAP_HOLE_ID = "t-trap-hole"
CRUSH_CARD_VIRUS_ID = "t-crush-card-virus"
FIELD_SELECTION_RULES = {
    "m-caius-the-shadow-monarch": {
        "min_count": 1,
        "max_count": 1,
        "target_mode": "field-card",
        "zones": frozenset({"monster_zone", "spell_trap_zone"}),
        "categories": frozenset({"monster", "fusion", "spell", "trap"}),
        "target_owner": "opponent",
        "operation": "banish",
    },
    "m-ryko-lightsworn-hunter": {
        "min_count": 0,
        "max_count": 1,
        "target_mode": "field-opponent-card",
        "target_owner": "opponent",
        "zones": frozenset({"monster_zone", "spell_trap_zone", "field_zone"}),
        "categories": frozenset({"monster", "fusion", "spell", "trap"}),
        "source_zones": frozenset({"monster_zone"}),
        "operation": "destroy_and_mill",
    },
    "m-crass-clown": {
        "min_count": 1,
        "max_count": 1,
        "target_mode": "field-opponent-monster",
        "zones": frozenset({"monster_zone"}),
        "categories": frozenset({"monster", "fusion"}),
        "target_owner": "opponent",
        "operation": "return_to_hand",
    },
    "m-odd-eyes-advance-dragon": {
        "min_count": 1,
        "max_count": 1,
        "target_mode": "field-opponent-monster",
        "zones": frozenset({"monster_zone"}),
        "categories": frozenset({"monster", "fusion"}),
        "target_owner": "opponent",
        "operation": "destroy",
        "source_zones": frozenset({"monster_zone"}),
    },
    "m-night-assailant": {
        "min_count": 1,
        "max_count": 1,
        "target_mode": "field-opponent-monster",
        "zones": frozenset({"monster_zone"}),
        "categories": frozenset({"monster", "fusion"}),
        "target_owner": "opponent",
        "operation": "destroy",
        "source_zones": frozenset({"monster_zone"}),
    },
    "m-blue-eyes-solid-dragon": {
        "min_count": 1,
        "max_count": 1,
        "target_mode": "field-opponent-monster",
        "zones": frozenset({"monster_zone"}),
        "categories": frozenset({"monster", "fusion"}),
        "target_owner": "opponent",
        "face_up": True,
        "operation": "negate_effects",
        "source_zones": frozenset({"monster_zone"}),
    },
    "s-thousand-knives": {
        "min_count": 1,
        "max_count": 1,
        "target_mode": "field-opponent-monster",
        "zones": frozenset({"monster_zone"}),
        "categories": frozenset({"monster", "fusion"}),
        "target_owner": "opponent",
        "operation": "destroy",
        "source_zones": frozenset({"spell_trap_zone"}),
    },
    "s-magical-dimension": {
        "min_count": 0,
        "max_count": 1,
        "target_mode": "field-opponent-monster",
        "zones": frozenset({"monster_zone"}),
        "categories": frozenset({"monster", "fusion"}),
        "target_owner": "opponent",
        "operation": "destroy",
        "source_zones": frozenset({"spell_trap_zone"}),
    },
    "s-dicephoon": {
        "min_count": 1,
        "max_count": 2,
        "target_mode": "field-spell-trap",
        "zones": frozenset({"spell_trap_zone"}),
        "categories": frozenset({"spell", "trap"}),
        "operation": "destroy",
        "source_zones": frozenset({"spell_trap_zone"}),
    },
    "s-emergency-provisions": {
        "min_count": 1,
        "max_count": 6,
        "target_mode": "field-spell-trap",
        "zones": frozenset({"spell_trap_zone"}),
        "categories": frozenset({"spell", "trap"}),
        "operation": "send_to_grave_and_heal",
        "source_zones": frozenset({"spell_trap_zone"}),
    },
    "s-twin-twisters": {
        "min_count": 1,
        "max_count": 2,
        "target_mode": "field-opponent-spell-trap",
        "zones": frozenset({"spell_trap_zone"}),
        "categories": frozenset({"spell", "trap"}),
        "target_owner": "opponent",
        "source_zones": frozenset({"spell_trap_zone"}),
        "operation": "destroy",
    },
}
SPELL_RECOVERY_RULES = {
    "s-spell-reproduction": {
        "discard_category": "spell",
        "target_category": "spell",
        "target_mode": "grave-own-spell",
    },
    "s-magical-stone-excavation": {
        "discard_category": None,
        "target_category": None,
        "target_mode": "grave-own-any",
    },
}
EQUIP_SPELL_IDS = frozenset(
    {
        "s-horn-of-the-unicorn",
        "s-magic-formula",
        "s-butterfly-dagger-elma",
        "s-mask-of-the-accursed",
        "s-sword-of-deep-seated",
        NIBELUNGS_RING_ID,
    }
)
EffectAction = Callable[[dict[str, Any], EffectContext], None]


def _replace_state(state: dict[str, Any], replacement: Mapping[str, Any]) -> None:
    state.clear()
    state.update(replacement)


def activate_ready_solemn_wishes(state: dict[str, Any], player: str) -> bool:
    """Auto-flip face-down Solemn Wishes at the start of its controller's next turn."""
    if player not in {"player", "ai"} or state.get("over"):
        return False
    if trap_effect_is_negated(state, player):
        return False
    activated = False
    for card in _cards(state, player, "spell_trap_zone"):
        if (
            card
            and card.get("card_id") == "t-solemn-wishes"
            and card.get("face_down", False)
            and int(card.get("set_turn", state["turn"])) <= state["turn"] - 2
        ):
            card["face_down"] = False
            activated = True
    return activated


def apply_draw_triggers(state: dict[str, Any], player: str, drawn_count: int) -> None:
    if player not in {"player", "ai"}:
        raise DuelRuleError("Người chơi không hợp lệ.")
    if drawn_count <= 0 or state.get("over"):
        return
    has_solemn_wishes = any(
        card
        and card.get("card_id") == "t-solemn-wishes"
        and not card.get("face_down", False)
        and not trap_effect_is_negated(state, player)
        for card in _cards(state, player, "spell_trap_zone")
    )
    if has_solemn_wishes:
        change_life_points(state, player, 500)


def _cards(state: Mapping[str, Any], player: str, zone: str) -> list[Any]:
    return state["players"][player][zone]


def _is_union_equipped_spell(card: Mapping[str, Any]) -> bool:
    return bool(
        card.get("card_id") == "m-y-dragon-head"
        and card.get("union_equipped")
    )


def _face_up_monster(state: Mapping[str, Any], player: str, card_id: str) -> bool:
    return any(
        card
        and (card.get("clone_dragon_copied_card_id") or card.get("card_id")) == card_id
        and not card.get("face_down", False)
        for card in _cards(state, player, "monster_zone")
    )


def _is_spellcaster(card: Mapping[str, Any]) -> bool:
    race = str(card.get("race") or card.get("monsterType") or "").lower()
    return "spellcaster" in race or "phù thủy" in race


def _can_be_special_summoned(card: Mapping[str, Any]) -> bool:
    if card.get("card_id") == GANDORA_ID:
        return False
    return (
        not card.get(CRUSH_CARD_VIRUS_GY_LOCK)
        and (
            card.get("card_id")
            not in {VALKYRION_ID, CHAOS_EMPEROR_ID, CHAOS_LEVIANEER_ID}
            or card.get("properly_summoned", False)
        )
    )


def _level(card: Mapping[str, Any]) -> int:
    try:
        return int(card.get("level", card.get("lv", 0)))
    except (TypeError, ValueError):
        return 0


def _move_to_grave(state: dict[str, Any], instance_id: str) -> None:
    found = find_card(state, instance_id)
    if found and found[1] in {"monster_zone", "spell_trap_zone"}:
        move_card(state, instance_id, found[3]["owner"], "graveyard")


def _record_dice_roll(
    state: dict[str, Any], context: EffectContext, value: int
) -> None:
    seq = int(state.get("dice_roll_seq", 0)) + 1
    state["dice_roll_seq"] = seq
    state["last_dice_roll"] = {
        "seq": seq,
        "value": int(value),
        "card_id": context.card_id,
        "player": context.player,
        "source_instance_id": context.source_instance_id,
    }


def _record_coin_toss(
    state: dict[str, Any],
    *,
    player: str,
    card_id: str,
    source_instance_id: str,
    coin_has_picture: bool,
) -> None:
    seq = int(state.get("coin_toss_seq", 0)) + 1
    state["coin_toss_seq"] = seq
    state["last_coin_toss"] = {
        "seq": seq,
        "heads": bool(coin_has_picture),
        "card_id": card_id,
        "player": player,
        "source_instance_id": source_instance_id,
    }


def _apply_dice_stat_modifier(
    state: dict[str, Any],
    context: EffectContext,
    controller: str,
    operation: str,
    rng: Callable[[], float],
) -> None:
    value = int(rng() * 6) + 1
    _record_dice_roll(state, context, value)
    for monster in _cards(state, controller, "monster_zone"):
        if not monster or monster.get("category") not in {"monster", "fusion"}:
            continue
        for stat in ("atk", "def"):
            updated = add_stat_modifier(
                state,
                target_instance_id=monster["instance_id"],
                source_instance_id=context.source_instance_id,
                source_card_id=context.card_id,
                owner=context.player,
                stat=stat,
                operation=operation,
                value=value,
                duration={"type": "turn_end"},
            )
            _replace_state(state, updated)


def _return_monster_to_controller_hand(
    state: dict[str, Any], controller: str, monster: dict[str, Any]
) -> None:
    """Return a monster to its current controller's hand and transfer permanent ownership."""
    monster["owner"] = controller
    monster.pop("temporary_control", None)
    move_card(state, monster["instance_id"], controller, "hand")


def _finish_spell(
    state: dict[str, Any], context: EffectContext, *, keep_on_field: bool = False
) -> None:
    source = find_card(state, context.source_instance_id)
    if not source or source[1] != "spell_trap_zone":
        return
    if keep_on_field:
        source[3]["face_down"] = False
    else:
        _move_to_grave(state, context.source_instance_id)


def _draw(state: dict[str, Any], player: str, count: int) -> int:
    if count <= 0 or state.get("over"):
        return 0
    next_state, drawn = draw_cards(state, player, count)
    _replace_state(state, next_state)
    apply_draw_triggers(state, player, len(drawn))
    return len(drawn)


def _mill_top_cards(state: dict[str, Any], player: str, count: int) -> None:
    deck = _cards(state, player, "deck")
    for _ in range(min(count, len(deck))):
        move_card(state, deck[-1]["instance_id"], player, "graveyard")


def _shuffle(cards: list[dict[str, Any]], rng: Callable[[], float]) -> None:
    for index in range(len(cards) - 1, 0, -1):
        swap_index = int(rng() * (index + 1))
        cards[index], cards[swap_index] = cards[swap_index], cards[index]


def _target(state: Mapping[str, Any], context: EffectContext) -> tuple[str, str, int, dict[str, Any]]:
    if not context.target_instance_ids:
        raise DuelRuleError("Hiệu ứng này cần chọn mục tiêu.")
    found = find_card(state, context.target_instance_ids[0])
    if not found:
        raise DuelRuleError("Mục tiêu hiệu ứng không còn hợp lệ.")
    return found


def _target_in_zone(
    state: Mapping[str, Any],
    target_id: str,
    zones: frozenset[str],
    *,
    owner: str | None = None,
    category: str | None = None,
    face_up: bool | None = None,
) -> bool:
    found = find_card(state, target_id)
    if not found or found[1] not in zones:
        return False
    if owner is not None and found[0] != owner:
        return False
    card = found[3]
    if category is not None and card.get("category") != category:
        if not (
            found[1] == "spell_trap_zone"
            and _is_union_equipped_spell(card)
            and category in {"spell", "trap"}
        ):
            return False
    if face_up is not None and (not card.get("face_down", False)) != face_up:
        return False
    return True


def _special_summon_target_in_zone(
    state: Mapping[str, Any],
    target_id: str,
    zones: frozenset[str],
    *,
    owner: str | None = None,
) -> bool:
    target = find_card(state, target_id)
    return bool(
        target
        and target[1] in zones
        and (owner is None or target[0] == owner)
        and target[3].get("category") == "monster"
        and _can_be_special_summoned(target[3])
    )


SPECIAL_SUMMON_ZONE_ORDER = (2, 1, 3, 0, 4)


def _empty_monster_zone(
    state: Mapping[str, Any],
    player: str,
    *,
    freed_indexes: set[int] | frozenset[int] = frozenset(),
) -> int | None:
    monsters = _cards(state, player, "monster_zone")
    return next(
        (
            index
            for index in SPECIAL_SUMMON_ZONE_ORDER
            if index < len(monsters)
            and (monsters[index] is None or index in freed_indexes)
        ),
        None,
    )


def _empty_spell_trap_zone(state: Mapping[str, Any], player: str) -> int | None:
    return next(
        (
            index
            for index, card in enumerate(_cards(state, player, "spell_trap_zone"))
            if card is None
        ),
        None,
    )


def _queue_trap_hole_triggers(
    state: dict[str, Any],
    summoned_player: str,
    monster_instance_id: str,
    summon_method: str,
) -> None:
    if summon_method not in {"normal", "tribute", "special", "flip", "set"}:
        return
    summoned = find_card(state, monster_instance_id)
    if (
        not summoned
        or summoned[1] != "monster_zone"
        or summoned[0] != summoned_player
    ):
        return
    trap_owner = opponent_of(summoned_player)
    pending_triggers = state.setdefault("pending_card_triggers", [])
    if any(
        trigger.get("card_id") == TRAP_HOLE_ID
        and trigger.get("summoned_instance_id") == monster_instance_id
        for trigger in pending_triggers
    ):
        return
    for trap in _cards(state, trap_owner, "spell_trap_zone"):
        if (
            trap
            and trap.get("card_id") == TRAP_HOLE_ID
            and trap.get("face_down", False)
            and int(trap.get("set_turn", state["turn"])) < state["turn"]
        ):
            pending_triggers.append(
                {
                    "card_id": TRAP_HOLE_ID,
                    "source_instance_id": trap["instance_id"],
                    "player": trap_owner,
                    "summoned_instance_id": monster_instance_id,
                }
            )
            break


def _queue_cloning_triggers(
    state: dict[str, Any],
    summoned_player: str,
    monster_instance_id: str,
    summon_method: str,
) -> None:
    if summon_method not in {"normal", "tribute", "special"}:
        return
    summoned = find_card(state, monster_instance_id)
    if (
        not summoned
        or summoned[1] != "monster_zone"
        or summoned[3].get("face_down", False)
        or summoned[0] != summoned_player
    ):
        return
    trap_owner = opponent_of(summoned_player)
    pending_triggers = state.setdefault("pending_card_triggers", [])
    for trap in _cards(state, trap_owner, "spell_trap_zone"):
        if (
            trap
            and trap.get("card_id") == CLONING_TRAP_ID
            and trap.get("face_down", False)
            and int(trap.get("set_turn", state["turn"])) < state["turn"]
            and not any(
                trigger.get("card_id") == CLONING_TRAP_ID
                and trigger.get("source_instance_id") == trap["instance_id"]
                and trigger.get("summoned_instance_id") == monster_instance_id
                for trigger in pending_triggers
            )
        ):
            pending_triggers.append(
                {
                    "card_id": CLONING_TRAP_ID,
                    "source_instance_id": trap["instance_id"],
                    "player": trap_owner,
                    "summoned_instance_id": monster_instance_id,
                }
            )


def _special_summon(
    state: dict[str, Any],
    player: str,
    instance_id: str,
    *,
    position: str = "attack",
    allow_fusion: bool = False,
    zone_index: int | None = None,
    face_down: bool = False,
) -> bool:
    monster_zone = _cards(state, player, "monster_zone")
    if (
        zone_index is not None
        and (not isinstance(zone_index, int) or zone_index < 0 or zone_index >= len(monster_zone) or monster_zone[zone_index] is not None)
    ):
        zone_index = None
    if zone_index is None:
        zone_index = _empty_monster_zone(state, player)
    found = find_card(state, instance_id)
    if (
        zone_index is None
        or not found
        or (
            found[3].get("category") != "monster"
            and not (allow_fusion and found[3].get("category") == "fusion")
        )
            or not _can_be_special_summoned(found[3])
    ):
        return False
    if found[1] == "graveyard":
        # Khi hồi sinh quái thú từ Mộ về sân người gọi, quyền sở hữu thuộc về người đó từ lúc này.
        found[3]["owner"] = player
        found[3].pop("temporary_control", None)
    move_card(
        state,
        instance_id,
        player,
        "monster_zone",
        destination_index=zone_index,
    )
    monster = _cards(state, player, "monster_zone")[zone_index]
    monster["face_down"] = bool(face_down)
    opponent = opponent_of(player)
    jar_applies = (
        state.get("effect_protection", {}).get(player) != state["turn"]
        and not trap_effect_is_negated(state, opponent)
        and any(
            trap
            and trap.get("card_id") == "t-dragon-capture-jar"
            and not trap.get("face_down", False)
            for trap in _cards(state, opponent, "spell_trap_zone")
        )
    )
    monster["position"] = (
        "defense"
        if monster["face_down"] or (jar_applies and _is_dragon(monster))
        else position
    )
    monster["summon_method"] = "special"
    monster["summoned_turn"] = state["turn"]
    if monster["face_down"]:
        return True
    triggered, still_on_field = apply_slifer_thunderforce(
        state, player, instance_id
    )
    if triggered and not still_on_field:
        return False
    if not triggered and find_card(state, instance_id):
        resolve_monster_summon_effects(state, player, instance_id, "special")
    elif triggered and still_on_field and current_stats(state, instance_id)["atk" if monster["position"] != "defense" else "def"] > 0 and find_card(state, instance_id):
        resolve_monster_summon_effects(state, player, instance_id, "special")
    return True


MAIDEN_ID = "m-maiden-with-eyes-of-blue"
BLUE_FLAME_SWORDSMAN_ID = "m-blue-flame-swordsman"


def blue_flame_swordsman_targets(
    state: Mapping[str, Any], player: str, source_instance_id: str
) -> list[dict[str, Any]]:
    """Return all other face-up monsters controlled by player."""
    return [
        card
        for card in state["players"][player].get("monster_zone", [])
        if card
        and not card.get("face_down", False)
        and card.get("instance_id") != source_instance_id
    ]


def can_activate_blue_flame_swordsman(
    state: Mapping[str, Any], player: str, source_instance_id: str
) -> bool:
    if state.get("phase") != "battle":
        return False
    source = find_card(state, source_instance_id)
    if (
        not source
        or source[0] != player
        or source[1] != "monster_zone"
        or source[3].get("card_id") != BLUE_FLAME_SWORDSMAN_ID
        or source[3].get("face_down", False)
        or monster_effects_are_negated(state, source_instance_id)
    ):
        return False
    usage_key = f"{player}:{BLUE_FLAME_SWORDSMAN_ID}:{source_instance_id}"
    if state.get("effect_uses", {}).get(usage_key) == state.get("turn"):
        return False
    if current_stats(state, source_instance_id)["atk"] < 600:
        return False
    return bool(blue_flame_swordsman_targets(state, player, source_instance_id))


def queue_blue_flame_swordsman_selection(
    state: dict[str, Any], player: str, source_instance_id: str
) -> bool:
    if not can_activate_blue_flame_swordsman(state, player, source_instance_id):
        return False
    targets = blue_flame_swordsman_targets(state, player, source_instance_id)
    state["pending_decision"] = {
        "type": "blue_flame_swordsman_select",
        "player": player,
        "source_instance_id": source_instance_id,
        "effect_card_id": BLUE_FLAME_SWORDSMAN_ID,
        "effect_id": "activate",
        "min_count": 0,
        "max_count": 1,
        "target_mode": "own-other-face-up-monster",
        "eligible_target_instance_ids": [card["instance_id"] for card in targets],
        "eligible_cards": [
            {
                "instance_id": card["instance_id"],
                "card_id": card["card_id"],
                "name": card.get("name", card["card_id"]),
                "zone": "monster_zone",
                "atk": current_stats(state, card["instance_id"])["atk"],
                "def": current_stats(state, card["instance_id"])["def"],
            }
            for card in targets
        ],
    }
    return True


def apply_blue_flame_swordsman_transfer(
    state: dict[str, Any],
    player: str,
    source_instance_id: str,
    target_instance_id: str,
) -> None:
    if not can_activate_blue_flame_swordsman(state, player, source_instance_id):
        raise DuelRuleError("Tay Kiếm Lửa Xanh không đủ điều kiện kích hoạt hiệu ứng.")
    eligible_ids = {
        card["instance_id"]
        for card in blue_flame_swordsman_targets(state, player, source_instance_id)
    }
    if target_instance_id not in eligible_ids:
        raise DuelRuleError("Hãy chọn 1 quái thú ngửa khác trên sân của bạn.")
    usage_key = f"{player}:{BLUE_FLAME_SWORDSMAN_ID}:{source_instance_id}"
    state.setdefault("effect_uses", {})[usage_key] = state.get("turn")

    updated = add_stat_modifier(
        state,
        target_instance_id=source_instance_id,
        source_instance_id=source_instance_id,
        source_card_id=BLUE_FLAME_SWORDSMAN_ID,
        owner=player,
        stat="atk",
        operation="decrease",
        value=600,
        duration={"type": "turn_end"},
    )
    _replace_state(state, updated)
    updated = add_stat_modifier(
        state,
        target_instance_id=target_instance_id,
        source_instance_id=source_instance_id,
        source_card_id=BLUE_FLAME_SWORDSMAN_ID,
        owner=player,
        stat="atk",
        operation="increase",
        value=600,
        duration={"type": "turn_end"},
    )
    _replace_state(state, updated)
    state["last_blue_flame_transfer"] = {
        "source_instance_id": source_instance_id,
        "target_instance_id": target_instance_id,
        "amount": 600,
        "turn": state.get("turn"),
    }
BLUE_EYES_WHITE_DRAGON_ID = "m-blue-eyes-white-dragon"
MANA_ID = "m-palladium-oracle-mana"
DARK_MAGICIAN_GIRL_ID = "m-dark-magician-girl"


def _maiden_blue_eyes_candidates(
    state: Mapping[str, Any], player: str
) -> list[tuple[str, dict[str, Any]]]:
    return [
        (zone, card)
        for zone in ("deck", "hand", "graveyard")
        for card in _cards(state, player, zone)
        if card.get("card_id") == BLUE_EYES_WHITE_DRAGON_ID
        and _can_be_special_summoned(card)
    ]


def _queue_maiden_summon_selection(
    state: dict[str, Any],
    player: str,
    source_instance_id: str,
    effect_id: str,
    *,
    min_count: int,
) -> bool:
    candidates = _maiden_blue_eyes_candidates(state, player)
    if not candidates or _empty_monster_zone(state, player) is None:
        return False
    state["pending_decision"] = {
        "type": "select_blue_eyes_summon",
        "player": player,
        "source_instance_id": source_instance_id,
        "effect_card_id": MAIDEN_ID,
        "effect_id": effect_id,
        "min_count": min_count,
        "max_count": 1,
        "target_mode": "hand-deck-grave-blue-eyes",
        "eligible_target_instance_ids": [
            card["instance_id"] for _, card in candidates
        ],
        "eligible_cards": [
            {
                "instance_id": card["instance_id"],
                "card_id": card["card_id"],
                "name": card.get("name", card["card_id"]),
                "zone": zone,
            }
            for zone, card in candidates
        ],
    }
    return True


def _destroy_monsters(state: dict[str, Any], owner: str, effect_player: str) -> None:
    if (
        effect_player != owner
        and state.get("effect_protection", {}).get(owner) == state["turn"]
    ):
        return
    for card in list(_cards(state, owner, "monster_zone")):
        if card:
            destroy_card(state, card["instance_id"], by_player=effect_player)


def _is_protected(
    state: Mapping[str, Any], owner: str, effect_player: str
) -> bool:
    return (
        owner != effect_player
        and state.get("effect_protection", {}).get(owner) == state["turn"]
    )


def _destroy_backrow(
    state: dict[str, Any], owner: str, *, by_player: str | None = None
) -> None:
    for card in list(_cards(state, owner, "spell_trap_zone")):
        if not card:
            continue
        if by_player and is_own_nibelungs_ring(card, by_player):
            continue
        destroy_card(state, card["instance_id"], by_player=by_player)
    if by_player and by_player != owner:
        for card in list(_cards(state, by_player, "spell_trap_zone")):
            if card and is_enemy_nibelungs_ring(card, by_player):
                destroy_card(state, card["instance_id"], by_player=by_player)


def _condition_face_up(state: Mapping[str, Any], context: EffectContext, card_id: str) -> bool:
    if _face_up_monster(state, context.player, card_id):
        return True
    return bool(
        card_id == "m-blue-eyes-white-dragon"
        and any(
            card
            and card.get("card_id") == "m-blue-eyes-alternative-white-dragon"
            and not card.get("face_down", False)
            and not card.get("monster_effects_negated", False)
            for card in _cards(state, context.player, "monster_zone")
        )
    )


def _can_activate_set_trap(state: Mapping[str, Any], context: EffectContext) -> bool:
    source = find_card(state, context.source_instance_id)
    return bool(
        source
        and source[1] == "spell_trap_zone"
        and source[3].get("face_down", False)
        and source[3].get("set_turn", 0) < state["turn"]
    )


def _is_crush_card_virus_attack_target(
    state: Mapping[str, Any], player: str, target_instance_id: Any
) -> bool:
    target = (
        find_card(state, target_instance_id)
        if isinstance(target_instance_id, str)
        else None
    )
    return bool(
        target
        and target[0] == player
        and target[1] == "monster_zone"
        and target[3].get("category") in {"monster", "fusion"}
        and str(target[3].get("attribute") or "").upper() == "DARK"
        and current_stats(state, target[3]["instance_id"])["atk"] < 1000
    )


def _is_battle_locked_by_trap(
    state: Mapping[str, Any], player: str, monster_instance_id: str
) -> bool:
    return any(
        trap
        and not trap.get("face_down", False)
        and trap.get("card_id")
        in {
            "t-spellbinding-circle",
            "t-shadow-spell",
            "t-nightmare-wheel",
            "t-kunai-with-chain",
        }
        and trap.get("target_instance_id") == monster_instance_id
        and not trap_effect_is_negated(state, owner)
        for owner in ("player", "ai")
        for trap in _cards(state, owner, "spell_trap_zone")
    )


def _is_prevented_from_attacking(
    state: Mapping[str, Any], monster_instance_id: str
) -> bool:
    if is_equipped_with_nibelungs_ring(state, monster_instance_id):
        return True
    return any(
        card
        and not card.get("face_down", False)
        and card.get("card_id") == "s-mask-of-the-accursed"
        and card.get("target_instance_id") == monster_instance_id
        and (
            card.get("category") != "trap"
            or not trap_effect_is_negated(state, owner)
        )
        for owner in ("player", "ai")
        for card in _cards(state, owner, "spell_trap_zone")
    )


def _trap_definition(
    card_id: str,
    resolver: EffectAction,
    *,
    target_validator: Callable[[Mapping[str, Any], str, EffectContext], bool] | None = None,
    requires_target: bool = False,
    phases: frozenset[str] = frozenset({"draw", "standby", "main1", "battle", "main2", "end"}),
    can_activate: Callable[[Mapping[str, Any], EffectContext], bool] | None = None,
    on_activate: Callable[[dict[str, Any], EffectContext], None] | None = None,
    can_chain: bool = True,
    auto_chain: bool = False,
) -> EffectDefinition:
    def resolve(state: dict[str, Any], context: EffectContext) -> None:
        source = find_card(state, context.source_instance_id)
        if source and source[1] == "spell_trap_zone":
            source[3]["face_down"] = False
        resolver(state, context)

    return EffectDefinition(
        card_id=card_id,
        effect_id="activate",
        effect_type="activated",
        speed=2,
        resolve=resolve,
        can_activate=can_activate or _can_activate_set_trap,
        on_activate=on_activate,
        target_is_valid=target_validator,
        source_zones=frozenset({"spell_trap_zone"}),
        phases=phases,
        requires_target=requires_target,
        can_chain=can_chain,
        auto_chain=auto_chain,
    )


def _spell_definition(
    card_id: str,
    action: EffectAction,
    *,
    condition: Callable[[Mapping[str, Any], EffectContext], bool] | None = None,
    on_activate: Callable[[dict[str, Any], EffectContext], None] | None = None,
    target_validator: Callable[[Mapping[str, Any], str, EffectContext], bool] | None = None,
    requires_target: bool = False,
    keep_on_field: bool = False,
    destination_zone: str = "spell_trap_zone",
    can_chain: bool | None = None,
) -> EffectDefinition:
    is_quick = card_id in QUICK_SPELL_IDS
    quick_phases = frozenset({"draw", "standby", "main1", "battle", "main2", "end"})
    resolved_can_chain = is_quick if can_chain is None else can_chain

    def resolve(state: dict[str, Any], context: EffectContext) -> None:
        action(state, context)
        pending = state.get("pending_decision")
        if (
            not pending
            or pending.get("source_instance_id") != context.source_instance_id
        ):
            _finish_spell(state, context, keep_on_field=keep_on_field)

    return EffectDefinition(
        card_id=card_id,
        effect_id="activate",
        effect_type="activated",
        speed=2 if is_quick else 1,
        resolve=resolve,
        can_activate=condition,
        on_activate=on_activate,
        target_is_valid=target_validator,
        source_zones=(
            frozenset({"hand", "spell_trap_zone"})
            if is_quick
            else frozenset({"hand"})
        ),
        phases=quick_phases if is_quick else MAIN_PHASES,
        requires_target=requires_target,
        can_chain=resolved_can_chain,
        move_source_on_activation=True,
        destination_zone=destination_zone,
    )


def build_effect_registry(
    random_source: Callable[[], float] | None = None,
) -> EffectRegistry:
    """Build the backend registry for effects already implemented in duelEffects.js."""
    rng = random_source or random.SystemRandom().random
    registry = EffectRegistry()

    def spell(
        card_id: str,
        action: EffectAction,
        **options: Any,
    ) -> None:
        registry.register(
            _spell_definition(card_id, action, **options)
        )

    def plain(
        card_id: str,
        action: EffectAction,
        *,
        keep: bool = False,
        condition: EffectCondition | None = None,
        destination_zone: str = "spell_trap_zone",
        can_chain: bool | None = None,
    ) -> None:
        spell(
            card_id,
            action,
            keep_on_field=keep,
            condition=condition,
            destination_zone=destination_zone,
            can_chain=can_chain,
        )

    # Phù Thủy Thời Gian: mặt có hình phá quái thú đối thủ, mặt kia phá quái thú của mình.
    def time_wizard_condition(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        source = find_card(state, context.source_instance_id)
        usage_key = f"{context.source_instance_id}:m-time-wizard"
        return bool(
            source
            and source[1] == "monster_zone"
            and not source[3].get("face_down", False)
            and state.get("effect_uses", {}).get(usage_key) != state["turn"]
        )

    def mark_time_wizard_use(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        state.setdefault("effect_uses", {})[
            f"{context.source_instance_id}:m-time-wizard"
        ] = state["turn"]

    def _resolve_time_wizard(
        state: dict[str, Any],
        player: str,
        source_instance_id: str,
        coin_rng: Callable[[], float],
    ) -> None:
        coin_has_picture = coin_rng() < 0.5
        _record_coin_toss(
            state,
            player=player,
            card_id="m-time-wizard",
            source_instance_id=source_instance_id,
            coin_has_picture=coin_has_picture,
        )
        if coin_has_picture:
            _destroy_monsters(state, opponent_of(player), player)
            return

        damage_basis = 0
        for monster in list(_cards(state, player, "monster_zone")):
            if not monster:
                continue
            face_up = not monster.get("face_down", False)
            atk = (
                current_stats(state, monster["instance_id"])["atk"]
                if face_up
                else 0
            )
            destroyed = destroy_card(
                state,
                monster["instance_id"],
                by_player=player,
            )
            if destroyed and face_up:
                damage_basis += atk
        if damage_basis:
            change_life_points(state, player, -(damage_basis // 2))

    def time_wizard(state: dict[str, Any], context: EffectContext) -> None:
        _resolve_time_wizard(state, context.player, context.source_instance_id, rng)

    registry.register(
        EffectDefinition(
            card_id="m-time-wizard",
            effect_id="activate",
            effect_type="activated",
            speed=1,
            resolve=time_wizard,
            can_activate=time_wizard_condition,
            on_activate=mark_time_wizard_use,
            source_zones=frozenset({"monster_zone"}),
            phases=MAIN_PHASES,
        )
    )

    def blue_eyes_alternative_condition(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        source = find_card(state, context.source_instance_id)
        usage_key = f"{context.source_instance_id}:m-blue-eyes-alternative-white-dragon"
        return bool(
            source
            and source[1] == "monster_zone"
            and not source[3].get("face_down", False)
            and state.get("effect_uses", {}).get(usage_key) != state["turn"]
        )

    def blue_eyes_alternative_target_is_valid(
        state: Mapping[str, Any],
        target_id: str,
        context: EffectContext,
    ) -> bool:
        target = find_card(state, target_id)
        return bool(
            target
            and target[0] == opponent_of(context.player)
            and target[1] == "monster_zone"
            and target[3].get("category") in {"monster", "fusion"}
        )

    def blue_eyes_alternative(state: dict[str, Any], context: EffectContext) -> None:
        source = find_card(state, context.source_instance_id)
        source_zone_index = source[2] if source and source[1] == "monster_zone" else -1
        target = find_card(state, context.target_instance_ids[0])
        target_player = target[0] if target else opponent_of(context.player)
        target_zone_index = target[2] if target and target[1] == "monster_zone" else -1
        target_instance_id = target[3]["instance_id"] if target else context.target_instance_ids[0]
        destroyed = False
        if (
            target
            and target[1] == "monster_zone"
            and not _is_protected(state, target[0], context.player)
        ):
            destroyed = bool(
                destroy_card(state, target_instance_id, by_player=context.player)
            )
        source = find_card(state, context.source_instance_id)
        if source and source[1] == "monster_zone":
            source[3]["cannot_attack_turn"] = state["turn"]
        triggers = state.setdefault("last_black_luster_triggers", [])
        next_seq = (int(triggers[-1].get("seq", 0)) if triggers else 0) + 1
        triggers.append(
            {
                "seq": next_seq,
                "player": context.player,
                "source_instance_id": context.source_instance_id,
                "source_zone_index": source_zone_index,
                "target_player": target_player,
                "target_zone_index": target_zone_index,
                "target_instance_id": target_instance_id,
                "banished": destroyed,
                "destination": "graveyard",
            }
        )

    def mark_blue_eyes_alternative_use(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        state.setdefault("effect_uses", {})[
            f"{context.source_instance_id}:m-blue-eyes-alternative-white-dragon"
        ] = state["turn"]

    # Rồng Trắng Mắt Xanh Thay Thế: mỗi lượt một lần phá quái thú đối thủ và không thể tấn công lượt đó.
    registry.register(
        EffectDefinition(
            card_id="m-blue-eyes-alternative-white-dragon",
            effect_id="activate",
            effect_type="activated",
            speed=1,
            resolve=blue_eyes_alternative,
            can_activate=blue_eyes_alternative_condition,
            on_activate=mark_blue_eyes_alternative_use,
            target_is_valid=blue_eyes_alternative_target_is_valid,
            source_zones=frozenset({"monster_zone"}),
            phases=MAIN_PHASES,
            requires_target=True,
        )
    )

    def black_luster_soldier_condition(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        source = find_card(state, context.source_instance_id)
        usage_key = f"{context.player}:{context.source_instance_id}:black-luster-choice"
        attacked_ids = state.get("attacked", {}).get(context.player, [])
        opposing_player = opponent_of(context.player)
        has_opponent_monster = any(
            card is not None
            for card in _cards(state, opposing_player, "monster_zone")
        )
        return bool(
            source
            and source[0] == context.player
            and source[1] == "monster_zone"
            and not source[3].get("face_down", False)
            and not monster_effects_are_negated(state, context.source_instance_id)
            and state.get("effect_uses", {}).get(usage_key) != state["turn"]
            and context.source_instance_id not in attacked_ids
            and has_opponent_monster
        )

    def black_luster_soldier_target_is_valid(
        state: Mapping[str, Any],
        target_id: str,
        context: EffectContext,
    ) -> bool:
        target = find_card(state, target_id)
        return bool(
            target
            and target[0] == opponent_of(context.player)
            and target[1] == "monster_zone"
            and target[3].get("category") in {"monster", "fusion"}
        )

    def mark_black_luster_soldier_use(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        state.setdefault("effect_uses", {})[
            f"{context.player}:{context.source_instance_id}:black-luster-choice"
        ] = state["turn"]

    def banish_black_luster_soldier_target(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        target_id = context.target_instance_ids[0]
        target = find_card(state, target_id)
        if not target or target[1] != "monster_zone":
            return
        target_player = target[0]
        target_zone_index = target[2]
        destroyed = destroy_card(
            state,
            target_id,
            by_player=context.player,
            destination_zone="banished",
        )
        source = find_card(state, context.source_instance_id)
        if source and source[1] == "monster_zone":
            source[3]["cannot_attack_turn"] = state["turn"]
        seq = int(state.get("black_luster_trigger_seq") or 0) + 1
        state["black_luster_trigger_seq"] = seq
        events = state.setdefault("last_black_luster_triggers", [])
        events.append(
            {
                "seq": seq,
                "player": context.player,
                "source_instance_id": context.source_instance_id,
                "source_zone_index": (
                    source[2] if source and source[1] == "monster_zone" else -1
                ),
                "target_player": target_player,
                "target_zone_index": target_zone_index,
                "target_instance_id": target_id,
                "banished": destroyed is not None,
            }
        )
        if len(events) > 8:
            del events[:-8]

    registry.register(
        EffectDefinition(
            card_id="m-black-luster-soldier-envoy-of-the-beginning",
            effect_id="banish_monster",
            effect_type="activated",
            speed=1,
            resolve=banish_black_luster_soldier_target,
            can_activate=black_luster_soldier_condition,
            on_activate=mark_black_luster_soldier_use,
            target_is_valid=black_luster_soldier_target_is_valid,
            source_zones=frozenset({"monster_zone"}),
            phases=MAIN_PHASES,
            requires_target=True,
        )
    )

    def kuriboh_condition(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        source = find_card(state, context.source_instance_id)
        pending_battle = state.get("pending_battle")
        chain = state.get("chain", {})
        links = chain.get("links", [])
        return bool(
            source
            and source[0] == context.player
            and source[1] == "hand"
            and source[3].get("card_id") == KURIBOH_ID
            and isinstance(pending_battle, Mapping)
            and pending_battle.get("attacker_player") == opponent_of(context.player)
            and not is_battle_destruction_protected(state, context.player)
            and any(_cards(state, context.player, "monster_zone"))
            and not state.get("battle", {}).get("attack_cancelled")
            and chain.get("status") == "open"
            and chain.get("priority_player") == context.player
            and (
                not links
                or links[-1].get("player") == opponent_of(context.player)
            )
        )

    def kuriboh_resolve(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        source = find_card(state, context.source_instance_id)
        if source and source[1] == "hand":
            move_card(
                state,
                context.source_instance_id,
                source[3]["owner"],
                "graveyard",
            )
        state.setdefault("battle_destruction_protection", {})[context.player] = state["turn"]

    registry.register(
        EffectDefinition(
            card_id=KURIBOH_ID,
            effect_id="activate",
            effect_type="quick",
            speed=2,
            resolve=kuriboh_resolve,
            can_activate=kuriboh_condition,
            source_zones=frozenset({"hand"}),
            phases=frozenset({"battle"}),
            can_chain=True,
        )
    )

    def electromagnetic_turtle_condition(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        source = find_card(state, context.source_instance_id)
        pending_battle = state.get("pending_battle")
        chain = state.get("chain", {})
        links = chain.get("links", [])
        opponent = opponent_of(context.player)
        usage_key = f"{context.player}:{ELECTROMAGNETIC_TURTLE_ID}"
        return bool(
            source
            and source[0] == context.player
            and source[1] == "graveyard"
            and source[3].get("card_id") == ELECTROMAGNETIC_TURTLE_ID
            and not state.get("duel_uses", {}).get(usage_key)
            and state.get("turn_player") == opponent
            and state.get("phase") == "battle"
            and isinstance(pending_battle, Mapping)
            and pending_battle.get("attacker_player") == opponent
            and not state.get("battle", {}).get("attack_cancelled")
            and chain.get("status") == "open"
            and chain.get("priority_player") == context.player
            and (not links or links[-1].get("player") == opponent)
        )

    def electromagnetic_turtle_on_activate(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        source = find_card(state, context.source_instance_id)
        if not source or source[0] != context.player or source[1] != "graveyard":
            raise DuelRuleError("Rùa Điện Nam Châm phải nằm trong Mộ để kích hoạt.")
        usage_key = f"{context.player}:{ELECTROMAGNETIC_TURTLE_ID}"
        if state.get("duel_uses", {}).get(usage_key):
            raise DuelRuleError("Hiệu ứng của Rùa Điện Nam Châm chỉ được dùng một lần mỗi Duel.")
        state.setdefault("duel_uses", {})[usage_key] = True
        record_grave_reveal_event(
            state, context.player, source[3], operation="banish"
        )
        move_card(
            state,
            context.source_instance_id,
            source[0],
            "banished",
        )

    def electromagnetic_turtle_resolve(
        state: dict[str, Any], _context: EffectContext
    ) -> None:
        state.setdefault("battle", {}).update(
            {"attack_cancelled": True, "phase_ended": True}
        )

    registry.register(
        EffectDefinition(
            card_id=ELECTROMAGNETIC_TURTLE_ID,
            effect_id="activate",
            effect_type="quick",
            speed=2,
            resolve=electromagnetic_turtle_resolve,
            can_activate=electromagnetic_turtle_condition,
            on_activate=electromagnetic_turtle_on_activate,
            source_zones=frozenset({"graveyard"}),
            phases=frozenset({"battle"}),
            can_chain=True,
        )
    )

    def maiden_quick_can_activate(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        source = find_card(state, context.source_instance_id)
        chain = state.get("chain", {})
        links = chain.get("links", [])
        if (
            not source
            or source[0] != context.player
            or source[1] != "monster_zone"
            or source[3].get("card_id") != MAIDEN_ID
            or source[3].get("face_down", False)
            or monster_effects_are_negated(state, context.source_instance_id)
            or state.get("effect_uses", {}).get(
                f"{context.player}:{MAIDEN_ID}"
            ) == state["turn"]
            or chain.get("status") != "open"
            or chain.get("priority_player") != context.player
            or not links
        ):
            return False
        previous_link = links[-1]
        return bool(
            previous_link.get("player") == opponent_of(context.player)
            and context.source_instance_id
            in previous_link.get("target_instance_ids", [])
            and _empty_monster_zone(state, context.player) is not None
            and _maiden_blue_eyes_candidates(state, context.player)
        )

    def mark_maiden_quick_use(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        state.setdefault("effect_uses", {})[
            f"{context.player}:{MAIDEN_ID}"
        ] = state["turn"]

    def maiden_quick_summon(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        chain_links = state.get("chain", {}).get("links", [])
        maiden_link_index = next(
            (
                index
                for index, link in enumerate(chain_links)
                if link.get("source_instance_id") == context.source_instance_id
                and link.get("effect_id") == context.effect_id
            ),
            None,
        )
        if maiden_link_index is None or maiden_link_index == 0:
            raise DuelRuleError("Không tìm thấy Chain Link được Thiếu Nữ Mắt Xanh phản hồi.")
        targeted_link_index = maiden_link_index - 1
        targeted_link = chain_links[targeted_link_index]
        if (
            targeted_link.get("player") != opponent_of(context.player)
            or context.source_instance_id
            not in targeted_link.get("target_instance_ids", [])
        ):
            raise DuelRuleError("Hiệu ứng của đối thủ không còn nhắm mục tiêu Thiếu Nữ Mắt Xanh.")
        negate_chain_link(state, targeted_link_index)

        candidates = _maiden_blue_eyes_candidates(state, context.player)
        if not candidates or _empty_monster_zone(state, context.player) is None:
            return
        if is_ai_controlled(state, context.player):
            zone, target = candidates[0]
            if _special_summon(state, context.player, target["instance_id"]):
                if zone == "deck":
                    _shuffle(_cards(state, context.player, "deck"), rng)
            return
        _queue_maiden_summon_selection(
            state,
            context.player,
            context.source_instance_id,
            "quick_summon",
            min_count=1,
        )

    registry.register(
        EffectDefinition(
            card_id=MAIDEN_ID,
            effect_id="quick_summon",
            effect_type="quick",
            speed=2,
            resolve=maiden_quick_summon,
            can_activate=maiden_quick_can_activate,
            on_activate=mark_maiden_quick_use,
            source_zones=frozenset({"monster_zone"}),
            can_chain=True,
        )
    )

    def white_stone_recover_can_activate(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        source = find_card(state, context.source_instance_id)
        usage_key = f"{context.player}:m-the-white-stone-of-ancients"
        return bool(
            source
            and source[0] == context.player
            and source[1] == "graveyard"
            and source[3].get("card_id") == "m-the-white-stone-of-ancients"
            and state.get("effect_uses", {}).get(usage_key) != state["turn"]
        )

    def white_stone_recover_target_is_valid(
        state: Mapping[str, Any],
        target_id: str,
        context: EffectContext,
    ) -> bool:
        target = find_card(state, target_id)
        return bool(
            target
            and target_id != context.source_instance_id
            and target[0] == context.player
            and target[1] == "graveyard"
            and target[3].get("card_id") == "m-blue-eyes-white-dragon"
        )

    def mark_white_stone_recover_use(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        state.setdefault("effect_uses", {})[
            f"{context.player}:m-the-white-stone-of-ancients"
        ] = state["turn"]
        source = find_card(state, context.source_instance_id)
        if source and source[3]:
            record_grave_reveal_event(
                state, context.player, source[3], operation="banish"
            )
        move_card(state, context.source_instance_id, context.player, "banished")

    def white_stone_recover(state: dict[str, Any], context: EffectContext) -> None:
        target = find_card(state, context.target_instance_ids[0])
        if (
            target
            and target[0] == context.player
            and target[1] == "graveyard"
            and target[3].get("card_id") == "m-blue-eyes-white-dragon"
        ):
            move_card(state, target[3]["instance_id"], context.player, "hand")

    registry.register(
        EffectDefinition(
            card_id="m-the-white-stone-of-ancients",
            effect_id="grave_recover",
            effect_type="activated",
            speed=1,
            resolve=white_stone_recover,
            can_activate=white_stone_recover_can_activate,
            on_activate=mark_white_stone_recover_use,
            target_is_valid=white_stone_recover_target_is_valid,
            source_zones=frozenset({"graveyard"}),
            phases=MAIN_PHASES,
            requires_target=True,
        )
    )

    def solid_dragon_can_respond(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        source = find_card(state, context.source_instance_id)
        chain = state.get("chain", {})
        usage_key = f"{context.player}:m-blue-eyes-solid-dragon:quick"
        has_blue_eyes_in_deck = any(
            card.get("card_id") == "m-blue-eyes-white-dragon"
            and _can_be_special_summoned(card)
            for card in _cards(state, context.player, "deck")
        )
        links = chain.get("links") or []
        latest_link = links[-1] if links else None
        # Chỉ ngắt ngang trong Chain khi đối thủ kích hoạt bài có tính chất phá hủy quái thú;
        # bài không phải phá hủy sẽ để giải quyết & vào Mộ xong rồi mới mở hộp thoại hỏi.
        is_destruction_threat = bool(
            latest_link
            and latest_link.get("player") == opponent_of(context.player)
            and latest_link.get("card_id") in SOLID_DRAGON_DESTRUCTION_CARD_IDS
        )
        return bool(
            source
            and source[0] == context.player
            and source[1] == "monster_zone"
            and not source[3].get("face_down", False)
            and not monster_effects_are_negated(state, context.source_instance_id)
            and has_blue_eyes_in_deck
            and chain.get("status") == "open"
            and chain.get("priority_player") == context.player
            and is_destruction_threat
            and state.get("effect_uses", {}).get(usage_key) != state["turn"]
        )

    def mark_solid_dragon_response(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        state.setdefault("effect_uses", {})[
            f"{context.player}:m-blue-eyes-solid-dragon:quick"
        ] = state["turn"]
        source = find_card(state, context.source_instance_id)
        if not source or source[1] != "monster_zone":
            raise DuelRuleError("Rồng Trắng Mắt Xanh Thể Rắn không còn trên sân.")
        owner = source[3]["owner"]
        source_zone_index = source[2]
        card_snapshot = deepcopy(source[3])
        move_card(state, context.source_instance_id, owner, "deck")
        _shuffle(_cards(state, owner, "deck"), rng)
        ret_seq = int(state.get("solid_dragon_return_seq") or 0) + 1
        state["solid_dragon_return_seq"] = ret_seq
        ret_events = state.setdefault("last_solid_dragon_return_events", [])
        ret_events.append(
            {
                "seq": ret_seq,
                "player": context.player,
                "source_instance_id": context.source_instance_id,
                "source_zone_index": source_zone_index,
                "after_destruction": True,
                "card": card_snapshot,
            }
        )
        if len(ret_events) > 10:
            del ret_events[:-10]
        # Hoãn Triệu hồi Rồng Trắng Mắt Xanh sang ngay sau khi bài phá hủy đối thủ đã giải quyết & vào Mộ
        state["_solid_dragon_post_chain_summon"] = {"player": context.player}

    def resolve_solid_dragon_response(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        # Nếu không ở chế độ hoãn sau bài phá hủy thì triệu hồi ngay (dự phòng cho các luồng gọi trực tiếp)
        if state.get("_solid_dragon_post_chain_summon"):
            return
        complete_post_chain_solid_dragon_summon(state, {"player": context.player})

    registry.register(
        EffectDefinition(
            card_id="m-blue-eyes-solid-dragon",
            effect_id="activate",
            effect_type="quick",
            speed=2,
            resolve=resolve_solid_dragon_response,
            can_activate=solid_dragon_can_respond,
            on_activate=mark_solid_dragon_response,
            source_zones=frozenset({"monster_zone"}),
            can_chain=True,
            auto_chain=False,
        )
    )

    def kaibaman_can_activate(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        source = find_card(state, context.source_instance_id)
        return bool(
            source
            and source[1] == "monster_zone"
            and not source[3].get("face_down", False)
            and any(
                card.get("card_id") == "m-blue-eyes-white-dragon"
                for zone in ("hand", "deck")
                for card in _cards(state, context.player, zone)
            )
        )

    def kaibaman(state: dict[str, Any], context: EffectContext) -> None:
        target = next(
            (
                (zone, card)
                for zone in ("hand", "deck")
                for card in _cards(state, context.player, zone)
                if card.get("card_id") == "m-blue-eyes-white-dragon"
            ),
            None,
        )
        if not target:
            return
        target_zone, blue_eyes = target
        if _special_summon(state, context.player, blue_eyes["instance_id"]):
            if target_zone == "deck":
                _shuffle(_cards(state, context.player, "deck"), rng)

    def tribute_kaibaman(state: dict[str, Any], context: EffectContext) -> None:
        move_card(
            state,
            context.source_instance_id,
            context.player,
            "graveyard",
        )

    # Kaibaman: hiến tế lá này để Triệu hồi Đặc biệt Rồng Trắng Mắt Xanh từ tay hoặc Bộ bài.
    registry.register(
        EffectDefinition(
            card_id="m-kaibaman",
            effect_id="activate",
            effect_type="activated",
            speed=1,
            resolve=kaibaman,
            can_activate=kaibaman_can_activate,
            on_activate=tribute_kaibaman,
            source_zones=frozenset({"monster_zone"}),
            phases=MAIN_PHASES,
        )
    )

    def blue_flame_swordsman_can_activate(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        return can_activate_blue_flame_swordsman(
            state, context.player, context.source_instance_id
        )

    def blue_flame_swordsman_resolve(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        target_ids = getattr(context, "target_ids", None) or ()
        if target_ids:
            apply_blue_flame_swordsman_transfer(
                state, context.player, context.source_instance_id, target_ids[0]
            )
            return
        queue_blue_flame_swordsman_selection(
            state, context.player, context.source_instance_id
        )

    # Tay Kiếm Lửa Xanh: Mỗi lượt một lần trong Giai đoạn Chiến đấu (Hiệu ứng Nhanh),
    # giảm 600 ATK của lá này để tăng 600 ATK cho 1 quái thú ngửa khác trên sân mình đến hết lượt.
    registry.register(
        EffectDefinition(
            card_id=BLUE_FLAME_SWORDSMAN_ID,
            effect_id="activate",
            effect_type="quick",
            speed=2,
            resolve=blue_flame_swordsman_resolve,
            can_activate=blue_flame_swordsman_can_activate,
            source_zones=frozenset({"monster_zone"}),
            phases=frozenset({"battle"}),
        )
    )

    def chaos_emperor_can_activate(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        source = find_card(state, context.source_instance_id)
        return bool(
            source
            and source[0] == context.player
            and source[1] == "monster_zone"
            and not source[3].get("face_down", False)
            and not monster_effects_are_negated(state, context.source_instance_id)
            and state["players"][context.player]["lp"] >= 1000
        )

    def chaos_emperor_cost(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        change_life_points(state, context.player, -1000, is_cost=True)

    def chaos_emperor_field_wipe(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        opponent = opponent_of(context.player)
        source_before = find_card(state, context.source_instance_id)
        source_zone_index = (
            source_before[2]
            if source_before and source_before[1] == "monster_zone"
            else -1
        )
        # Quét tuần tự sân đối thủ -> sân mình (Chúa Rồng nổ cuối cùng trên sân) -> tay đối thủ -> tay mình.
        ordered_entries: list[tuple[str, str, int, dict[str, Any]]] = []
        for target_side in (opponent, context.player):
            for zone_name in ("monster_zone", "spell_trap_zone", "field_zone"):
                zone_cards = list(state["players"][target_side].get(zone_name) or [])
                if zone_name == "monster_zone" and target_side == context.player:
                    non_source = [
                        (idx, card)
                        for idx, card in enumerate(zone_cards)
                        if card and card["instance_id"] != context.source_instance_id
                    ]
                    source_entries = [
                        (idx, card)
                        for idx, card in enumerate(zone_cards)
                        if card and card["instance_id"] == context.source_instance_id
                    ]
                    for idx, card in non_source + source_entries:
                        ordered_entries.append((target_side, zone_name, idx, card))
                else:
                    for idx, card in enumerate(zone_cards):
                        if card:
                            ordered_entries.append((target_side, zone_name, idx, card))
        for target_side in (opponent, context.player):
            for idx, card in enumerate(list(_cards(state, target_side, "hand"))):
                if card:
                    ordered_entries.append((target_side, "hand", idx, card))

        targets_meta: list[dict[str, Any]] = []
        sent_to_opponent_grave = 0
        for target_side, zone_name, zone_index, card in ordered_entries:
            instance_id = card["instance_id"]
            current_target = find_card(state, instance_id)
            if not current_target or current_target[1] != zone_name:
                continue
            if zone_name in {"monster_zone", "spell_trap_zone", "field_zone"}:
                if is_protected_from_harmful_effect(
                    state,
                    instance_id,
                    by_player=context.player,
                    consume_replacement=True,
                ):
                    targets_meta.append(
                        {
                            "target_player": target_side,
                            "target_zone": zone_name,
                            "target_zone_index": zone_index,
                            "target_instance_id": instance_id,
                            "sent": False,
                        }
                    )
                    continue
            moved = move_card(
                state,
                instance_id,
                current_target[3]["owner"],
                "graveyard",
            )
            moved_loc = find_card(state, instance_id) if moved else None
            was_sent = bool(moved_loc and moved_loc[1] == "graveyard")
            if was_sent and moved_loc[0] == opponent:
                sent_to_opponent_grave += 1
            targets_meta.append(
                {
                    "target_player": target_side,
                    "target_zone": zone_name,
                    "target_zone_index": zone_index,
                    "target_instance_id": instance_id,
                    "sent": was_sent,
                }
            )

        if sent_to_opponent_grave:
            change_life_points(
                state,
                opponent,
                -(sent_to_opponent_grave * 300),
            )
        seq = int(state.get("chaos_emperor_trigger_seq") or 0) + 1
        state["chaos_emperor_trigger_seq"] = seq
        events = state.setdefault("last_chaos_emperor_triggers", [])
        events.append(
            {
                "seq": seq,
                "player": context.player,
                "source_instance_id": context.source_instance_id,
                "source_zone_index": source_zone_index,
                "targets": targets_meta,
            }
        )
        if len(events) > 8:
            del events[:-8]

    # Chúa Rồng Hùng Mạnh: trả 1000 LP để gửi toàn bộ tay và sân vào Mộ.
    registry.register(
        EffectDefinition(
            card_id="m-chaos-emperor-dragon-envoy-of-the-end",
            effect_id="activate",
            effect_type="activated",
            speed=1,
            resolve=chaos_emperor_field_wipe,
            can_activate=chaos_emperor_can_activate,
            on_activate=chaos_emperor_cost,
            source_zones=frozenset({"monster_zone"}),
            phases=MAIN_PHASES,
        )
    )

    def blizzard_dragon_condition(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        source = find_card(state, context.source_instance_id)
        usage_key = f"{context.source_instance_id}:m-blizzard-dragon"
        return bool(
            source
            and source[1] == "monster_zone"
            and not source[3].get("face_down", False)
            and state.get("effect_uses", {}).get(usage_key) != state["turn"]
        )

    def blizzard_dragon(state: dict[str, Any], context: EffectContext) -> None:
        target = find_card(state, context.target_instance_ids[0])
        if (
            not target
            or target[1] != "monster_zone"
            or is_equipped_with_nibelungs_ring(state, target[3].get("instance_id"))
        ):
            return
        until_turn = state["turn"] + 1
        target[3]["cannot_attack_until_turn"] = until_turn
        target[3]["cannot_change_position_until_turn"] = until_turn

    def mark_blizzard_dragon_use(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        state.setdefault("effect_uses", {})[
            f"{context.source_instance_id}:m-blizzard-dragon"
        ] = state["turn"]

    # Rồng Băng Giá: mỗi lượt một lần, khóa tấn công và đổi thế của quái thú đối thủ đến hết lượt kế tiếp của họ.
    registry.register(
        EffectDefinition(
            card_id="m-blizzard-dragon",
            effect_id="activate",
            effect_type="activated",
            speed=1,
            resolve=blizzard_dragon,
            can_activate=blizzard_dragon_condition,
            on_activate=mark_blizzard_dragon_use,
            target_is_valid=lambda state, target, context: _target_in_zone(
                state,
                target,
                frozenset({"monster_zone"}),
                owner=opponent_of(context.player),
                category="monster",
            ),
            source_zones=frozenset({"monster_zone"}),
            phases=MAIN_PHASES,
            requires_target=True,
        )
    )

    def catapult_turtle_target_is_valid(
        state: Mapping[str, Any],
        target_id: str,
        context: EffectContext,
    ) -> bool:
        if target_id == context.source_instance_id:
            return False
        found = find_card(state, target_id)
        if not found:
            return False
        if context.payload.get("catapult_tribute_paid") == target_id:
            return True
        if is_equipped_with_nibelungs_ring(state, target_id):
            return False
        return (
            found[0] == context.player
            and found[1] == "monster_zone"
            and found[3].get("category") in {"monster", "fusion"}
        )

    def catapult_turtle_condition(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        source = find_card(state, context.source_instance_id)
        has_other_monster = any(
            monster
            and monster.get("instance_id") != context.source_instance_id
            and monster.get("category") in {"monster", "fusion"}
            for monster in _cards(state, context.player, "monster_zone")
        )
        return bool(
            source
            and source[1] == "monster_zone"
            and not source[3].get("face_down", False)
            and has_other_monster
            and len(context.target_instance_ids) == 1
        )

    def catapult_turtle_cost(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        target_id = context.target_instance_ids[0]
        target = find_card(state, target_id)
        if not target or target_id == context.source_instance_id:
            raise DuelRuleError("Quái thú hiến tế không còn hợp lệ.")
        context.payload["catapult_tribute_paid"] = target_id
        context.payload["damage"] = current_stats(state, target_id)["atk"] // 2
        move_card(state, target_id, context.player, "graveyard")

    def catapult_turtle(state: dict[str, Any], context: EffectContext) -> None:
        damage = context.payload.get("damage")
        if isinstance(damage, int) and not isinstance(damage, bool) and damage > 0:
            change_life_points(state, opponent_of(context.player), -damage)
            seq = int(state.get("catapult_fireball_seq", 0)) + 1
            state["catapult_fireball_seq"] = seq
            state.setdefault("last_catapult_fireballs", []).append(
                {
                    "seq": seq,
                    "player": context.player,
                    "source_instance_id": context.source_instance_id,
                    "damage": damage,
                }
            )

    # Rùa Biển Đại Bác: hiến tế một quái thú của bạn để gây sát thương bằng nửa ATK hiện tại.
    registry.register(
        EffectDefinition(
            card_id="m-catapult-turtle",
            effect_id="activate",
            effect_type="activated",
            speed=1,
            resolve=catapult_turtle,
            can_activate=catapult_turtle_condition,
            on_activate=catapult_turtle_cost,
            target_is_valid=catapult_turtle_target_is_valid,
            source_zones=frozenset({"monster_zone"}),
            phases=MAIN_PHASES,
            requires_target=True,
        )
    )

    def gandora_can_activate(
        state: Mapping[str, Any],
        context: EffectContext,
    ) -> bool:
        source = find_card(state, context.source_instance_id)
        usage_key = f"{context.source_instance_id}:{GANDORA_ID}"
        return bool(
            source
            and source[1] == "monster_zone"
            and not source[3].get("face_down", False)
            and state["players"][context.player]["lp"] > 0
            and state.get("effect_uses", {}).get(usage_key) != state["turn"]
        )

    def gandora_pay_half_lp(
        state: dict[str, Any],
        context: EffectContext,
    ) -> None:
        state.setdefault("effect_uses", {})[
            f"{context.source_instance_id}:{GANDORA_ID}"
        ] = state["turn"]
        lp = state["players"][context.player]["lp"]
        change_life_points(state, context.player, -((lp + 1) // 2), is_cost=True)

    def gandora(state: dict[str, Any], context: EffectContext) -> None:
        field_instance_ids = [
            card["instance_id"]
            for owner in ("player", "ai")
            for zone in ("monster_zone", "spell_trap_zone")
            for card in _cards(state, owner, zone)
            if card and card["instance_id"] != context.source_instance_id
        ]
        for instance_id in field_instance_ids:
            found = find_card(state, instance_id)
            if found and found[1] in {"monster_zone", "spell_trap_zone"}:
                destroy_card(
                    state,
                    instance_id,
                    by_player=context.player,
                    destination_zone="banished",
                )

        destroyed_count = 0
        for instance_id in field_instance_ids:
            found = find_card(state, instance_id)
            if found and found[1] == "banished":
                destroyed_count += 1
        source = find_card(state, context.source_instance_id)
        if destroyed_count and source and source[1] == "monster_zone":
            updated = add_stat_modifier(
                state,
                target_instance_id=context.source_instance_id,
                source_instance_id=context.source_instance_id,
                source_card_id=GANDORA_ID,
                owner=context.player,
                stat="atk",
                operation="increase",
                value=300 * destroyed_count,
                duration={"type": "permanent"},
            )
            _replace_state(state, updated)

    # Rồng Hủy Diệt Gandora: trả nửa LP, phá hủy rồi loại bỏ các lá khác và tăng ATK.
    registry.register(
        EffectDefinition(
            card_id=GANDORA_ID,
            effect_id="activate",
            effect_type="activated",
            speed=1,
            resolve=gandora,
            can_activate=gandora_can_activate,
            on_activate=gandora_pay_half_lp,
            source_zones=frozenset({"monster_zone"}),
            phases=MAIN_PHASES,
        )
    )

    # s-pot-of-greed — Hũ Tham Lam: rút 2 lá.
    plain("s-pot-of-greed", lambda state, context: _draw(state, context.player, 2))

    # s-raigeki — Lôi Kích: phá hủy toàn bộ quái thú đối thủ (chỉ kích hoạt khi đối thủ có quái thú trên sân).
    plain(
        "s-raigeki",
        lambda state, context: _destroy_monsters(
            state, opponent_of(context.player), context.player
        ),
        condition=lambda state, context: any(
            _cards(state, opponent_of(context.player), "monster_zone")
        ),
    )

    # Tia Sét Hủy Diệt: cần bài trên sân đối thủ, rồi chọn một trong hai hiệu ứng.
    def lightning_storm_can_activate(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        usage_key = f"{context.player}:s-lightning-storm"
        opponent = opponent_of(context.player)
        opponent_has_field_card = any(
            _cards(state, opponent, "monster_zone")
        ) or any(
            _cards(state, opponent, "spell_trap_zone")
        )
        return (
            context.payload.get("mode")
            in {"destroy_attack_monsters", "destroy_spell_traps"}
            and opponent_has_field_card
            and state.get("effect_uses", {}).get(usage_key) != state["turn"]
        )

    def lightning_storm_on_activate(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        usage_key = f"{context.player}:s-lightning-storm"
        state.setdefault("effect_uses", {})[usage_key] = state["turn"]

    def lightning_storm(state: dict[str, Any], context: EffectContext) -> None:
        opponent = opponent_of(context.player)
        if context.payload["mode"] == "destroy_attack_monsters":
            if _is_protected(state, opponent, context.player):
                return
            for monster in list(_cards(state, opponent, "monster_zone")):
                if (
                    monster
                    and not monster.get("face_down", False)
                    and monster.get("position") == "attack"
                ):
                    destroy_card(
                        state,
                        monster["instance_id"],
                        by_player=context.player,
                    )
        else:
            for card in list(_cards(state, opponent, "spell_trap_zone")):
                if card and not is_own_nibelungs_ring(card, context.player):
                    destroy_card(
                        state,
                        card["instance_id"],
                        by_player=context.player,
                    )
            for card in list(_cards(state, context.player, "spell_trap_zone")):
                if card and is_enemy_nibelungs_ring(card, context.player):
                    destroy_card(
                        state,
                        card["instance_id"],
                        by_player=context.player,
                    )

    spell(
        "s-lightning-storm",
        lightning_storm,
        condition=lightning_storm_can_activate,
        on_activate=lightning_storm_on_activate,
    )

    # Sao Chép Ma Thuật và Đá Ma Thuật Phát Sáng: lấy lại 1 lá từ Mộ sau khi trả chi phí.
    def spell_recovery_condition(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        paid_cost = state.get("_paid_spell_recovery")
        return paid_cost == {
            "player": context.player,
            "source_instance_id": context.source_instance_id,
            "eligible_target_instance_ids": context.payload.get(
                "eligible_target_instance_ids"
            ),
        }

    def spell_recovery(state: dict[str, Any], context: EffectContext) -> None:
        rule = SPELL_RECOVERY_RULES[context.card_id]
        eligible_target_ids = context.payload.get("eligible_target_instance_ids")
        available_target_ids = []
        if isinstance(eligible_target_ids, list):
            for instance_id in eligible_target_ids:
                target = find_card(state, instance_id)
                if (
                    target
                    and target[0] == context.player
                    and target[1] == "graveyard"
                    and (
                        not rule["target_category"]
                        or target[3].get("category") == rule["target_category"]
                    )
                ):
                    available_target_ids.append(instance_id)
        if not available_target_ids:
            return
        state["pending_decision"] = {
            "type": "select_graveyard_card",
            "player": context.player,
            "count": 1,
            "source_instance_id": context.source_instance_id,
            "effect_card_id": context.card_id,
            "target_mode": rule["target_mode"],
            "eligible_target_instance_ids": available_target_ids,
        }

    for recovery_card_id in SPELL_RECOVERY_RULES:
        spell(
            recovery_card_id,
            spell_recovery,
            condition=spell_recovery_condition,
        )

    # s-heavy-storm và s-harpies-feather-duster — Bão Lớn và Chổi Lông Vũ Harpie: phá hủy hàng sau đối thủ (chỉ kích hoạt khi hàng sau đối thủ có bài).
    for card_id in ("s-heavy-storm", "s-harpies-feather-duster"):
        plain(
            card_id,
            lambda state, context: _destroy_backrow(
                state, opponent_of(context.player), by_player=context.player
            ),
            condition=lambda state, context: any(
                _cards(state, opponent_of(context.player), "spell_trap_zone")
            ),
        )

    # s-card-of-sanctity — Thẻ Bài Thần Thánh: mỗi người rút đến khi có 6 lá trên tay.
    def card_of_sanctity(state: dict[str, Any], _context: EffectContext) -> None:
        for player in ("player", "ai"):
            if not state.get("over"):
                _draw(state, player, max(0, 6 - len(_cards(state, player, "hand"))))

    plain("s-card-of-sanctity", card_of_sanctity)

    # s-card-destruction — Hủy Diệt Bài Trên Tay: cả hai bỏ bài trên tay rồi rút lại số tương ứng.
    def card_destruction(state: dict[str, Any], _context: EffectContext) -> None:
        hand_sizes = {
            player: len(_cards(state, player, "hand"))
            for player in ("player", "ai")
        }
        for player in ("player", "ai"):
            for card in list(_cards(state, player, "hand")):
                move_card(state, card["instance_id"], player, "graveyard")
        for player in ("player", "ai"):
            if not state.get("over"):
                _draw(state, player, hand_sizes[player])

    plain("s-card-destruction", card_destruction)

    # s-graceful-charity — Lòng Hảo Tâm: rút 3 lá rồi chờ người chơi chọn 2 lá để bỏ.
    def graceful_charity(state: dict[str, Any], context: EffectContext) -> None:
        drawn = _draw(state, context.player, 3)
        if not state.get("over") and drawn == 3:
            state["pending_decision"] = {
                "type": "discard",
                "player": context.player,
                "count": 2,
                "source_instance_id": context.source_instance_id,
            }

    plain("s-graceful-charity", graceful_charity)

    # s-cost-down — Giáng Cấp: chọn 1 quái thú trên tay bạn để giảm Cấp đi 2 (tối thiểu còn Cấp 1).
    def cost_down_can_activate(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        return any(
            card.get("category") == "monster" and _level(card) > 0
            for card in _cards(state, context.player, "hand")
        )

    def cost_down(state: dict[str, Any], context: EffectContext) -> None:
        monsters = [
            card
            for card in _cards(state, context.player, "hand")
            if card.get("category") == "monster" and _level(card) > 0
        ]
        if not monsters:
            _move_to_grave(state, context.source_instance_id)
            return
        if is_ai_controlled(state, context.player):
            chosen = max(monsters, key=lambda c: (_level(c) >= 5, _level(c)))
            chosen["level"] = max(1, _level(chosen) - 2)
            _move_to_grave(state, context.source_instance_id)
            return
        state["pending_decision"] = {
            "type": "select_field_cards",
            "player": context.player,
            "source_instance_id": context.source_instance_id,
            "effect_card_id": "s-cost-down",
            "min_count": 1,
            "max_count": 1,
            "target_mode": "hand-monster",
        }

    spell(
        "s-cost-down",
        cost_down,
        condition=cost_down_can_activate,
        keep_on_field=True,
    )

    # s-reload — Nạp Đạn: đưa bài trên tay về Bộ bài, xáo trộn rồi rút lại số lá tương ứng.
    def reload(state: dict[str, Any], context: EffectContext) -> None:
        hand = _cards(state, context.player, "hand")
        count = len(hand)
        _cards(state, context.player, "deck").extend(hand[:])
        hand.clear()
        _shuffle(_cards(state, context.player, "deck"), rng)
        _draw(state, context.player, count)

    plain("s-reload", reload)

    # s-dice-of-destiny — Xúc Xắc Định Mệnh: tung xúc xắc và rút từ 1 đến 6 lá.
    def dice_of_destiny(state: dict[str, Any], context: EffectContext) -> None:
        roll = int(rng() * 6) + 1
        _record_dice_roll(state, context, roll)
        _draw(state, context.player, roll)

    plain("s-dice-of-destiny", dice_of_destiny)

    # Rồng Hỏa Diệm: Triệu hồi Đặc biệt từ tay khi đối thủ có ít nhất 2 quái thú.
    def burning_dragon_can_activate(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        source = find_card(state, context.source_instance_id)
        return bool(
            source
            and source[1] == "hand"
            and sum(
                1
                for monster in _cards(state, opponent_of(context.player), "monster_zone")
                if monster
            ) >= 2
            and _empty_monster_zone(state, context.player) is not None
        )

    def burning_dragon(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        _special_summon(state, context.player, context.source_instance_id)

    registry.register(
        EffectDefinition(
            card_id="m-burning-dragon",
            effect_id="activate",
            effect_type="activated",
            speed=1,
            resolve=burning_dragon,
            can_activate=burning_dragon_can_activate,
            source_zones=frozenset({"hand"}),
            phases=MAIN_PHASES,
            can_chain=False,
        )
    )

    # Quan Tài Của Phù Thủy: hiến tế quái thú, chọn Spellcaster từ tay rồi chọn quái thú để phá hủy.
    def magical_dimension(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        if not context.target_instance_ids:
            raise DuelRuleError("Quan Tài Của Phù Thủy cần chọn quái thú để Hiến tế.")
        tribute_id = context.target_instance_ids[0]
        tribute = find_card(state, tribute_id)
        if (
            not tribute
            or tribute[0] != context.player
            or tribute[1] != "monster_zone"
            or tribute[3].get("category") not in {"monster", "fusion"}
        ):
            raise DuelRuleError("Quái thú Hiến tế không còn hợp lệ.")
        move_card(state, tribute_id, context.player, "graveyard")
        candidates = [
            card
            for card in _cards(state, context.player, "hand")
            if card.get("category") in {"monster", "fusion"}
            and _is_spellcaster(card)
            and _can_be_special_summoned(card)
        ]
        if candidates and _empty_monster_zone(state, context.player) is not None:
            state["pending_decision"] = {
                "type": "select_field_cards",
                "player": context.player,
                "source_instance_id": context.source_instance_id,
                "effect_card_id": context.card_id,
                "selection_stage": "summon",
                "min_count": 1,
                "max_count": 1,
                "target_mode": "hand-spellcaster",
            }

    def magical_dimension_can_activate(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        return any(
            card.get("category") in {"monster", "fusion"}
            and _is_spellcaster(card)
            and _can_be_special_summoned(card)
            for card in _cards(state, context.player, "hand")
        )

    spell(
        "s-magical-dimension",
        magical_dimension,
        condition=magical_dimension_can_activate,
        target_validator=lambda state, target, context: _target_in_zone(
            state,
            target,
            frozenset({"monster_zone"}),
            owner=context.player,
        ),
        requires_target=True,
    )

    # Xúc Xắc Sấm Sét: tung xúc xắc 6 mặt và áp dụng hiệu ứng tương ứng.
    def dicephoon(state: dict[str, Any], context: EffectContext) -> None:
        roll = int(rng() * 6) + 1
        _record_dice_roll(state, context, roll)
        opposing_player = opponent_of(context.player)
        if roll in {2, 3, 4}:
            candidates = [
                card
                for card in _cards(state, opposing_player, "spell_trap_zone")
                if card and not is_own_nibelungs_ring(card, context.player)
            ] + [
                card
                for card in _cards(state, context.player, "spell_trap_zone")
                if card and is_enemy_nibelungs_ring(card, context.player)
            ]
            if not candidates:
                return
            if is_ai_controlled(state, context.player):
                preferred = next(
                    (
                        card
                        for card in candidates
                        if is_enemy_nibelungs_ring(card, context.player)
                    ),
                    candidates[0],
                )
                destroy_card(state, preferred["instance_id"], by_player=context.player)
                return
            state["pending_decision"] = {
                "type": "select_field_cards",
                "player": context.player,
                "source_instance_id": context.source_instance_id,
                "effect_card_id": "s-dicephoon",
                "dice_roll": roll,
                "min_count": 1,
                "max_count": 1,
                "target_mode": "field-opponent-spell-trap",
                "target_player": opposing_player,
                "eligible_target_instance_ids": [
                    card["instance_id"] for card in candidates
                ],
            }
        elif roll == 5:
            candidates = [
                card
                for card in _cards(state, opposing_player, "monster_zone")
                if card
            ]
            if not candidates:
                return
            if is_ai_controlled(state, context.player):
                for target in candidates[:2]:
                    destroy_card(state, target["instance_id"], by_player=context.player)
                return
            state["pending_decision"] = {
                "type": "select_field_cards",
                "player": context.player,
                "source_instance_id": context.source_instance_id,
                "effect_card_id": "s-dicephoon",
                "dice_roll": roll,
                "min_count": 1,
                "max_count": min(2, len(candidates)),
                "target_mode": "field-opponent-monster",
                "target_player": opposing_player,
            }
        elif roll in {1, 6}:
            change_life_points(state, opposing_player, -1000)

    plain("s-dicephoon", dicephoon)

    # Cấp Số Nhân: Hiến tế Kuriboh ngửa và Triệu hồi tối đa Kuriboh Token.
    def multiply(state: dict[str, Any], context: EffectContext) -> None:
        source = find_card(state, context.source_instance_id)
        if not source or source[1] != "spell_trap_zone":
            return
        tribute_id = (
            context.target_instance_ids[0]
            if context.target_instance_ids
            else context.payload.get("tribute_instance_id")
        )
        tribute = find_card(state, tribute_id) if isinstance(tribute_id, str) else None
        if (
            not tribute
            or tribute[0] != context.player
            or tribute[1] != "monster_zone"
            or tribute[3].get("card_id") != "m-kuriboh"
            or tribute[3].get("face_down", False)
        ):
            raise DuelRuleError("Cần Hiến tế Kuriboh ngửa làm chi phí.")
        move_card(state, tribute_id, context.player, "graveyard")
        monsters = _cards(state, context.player, "monster_zone")
        for slot in SPECIAL_SUMMON_ZONE_ORDER:
            if slot >= len(monsters) or monsters[slot] is not None:
                continue
            token = {
                "instance_id": f"{context.player}:kuriboh-token-{slot}",
                "card_id": "token-kuriboh",
                "name": "Kuriboh Token",
                "category": "monster",
                "monsterType": "Token",
                "attribute": "DARK",
                "race": "Quỷ",
                "level": 1,
                "atk": 300,
                "def": 200,
                "base_atk": 300,
                "base_def": 200,
                "image": "assets/images/artwork/Kuriboh.webp",
                "position": "defense",
                "face_down": False,
                "is_token": True,
                "owner": context.player,
                "summon_method": "special",
                "summoned_turn": state["turn"],
                "revival_count": 0,
            }
            _cards(state, context.player, "monster_zone")[slot] = token

    def _multiply_target_valid(
        state: Mapping[str, Any], target: str, context: EffectContext
    ) -> bool:
        if not _target_in_zone(
            state,
            target,
            frozenset({"monster_zone"}),
            owner=context.player,
            category="monster",
            face_up=True,
        ):
            return False
        found = find_card(state, target)
        return bool(found and found[3].get("card_id") == "m-kuriboh")

    spell(
        "s-multiply",
        multiply,
        keep_on_field=True,
        target_validator=_multiply_target_valid,
        requires_target=True,
    )

    # Thức Ăn Dự Phòng: thảy xúc xắc 6 mặt, gửi số lá Phép/Bẫy tương ứng vào Mộ, nhận 1000 LP mỗi lá.
    def emergency_provisions(state: dict[str, Any], context: EffectContext) -> None:
        roll = int(rng() * 6) + 1
        _record_dice_roll(state, context, roll)

        def is_eligible_spell_trap(card: dict[str, Any] | None) -> bool:
            return bool(
                card
                and card.get("instance_id") != context.source_instance_id
                and (
                    card.get("category") in {"spell", "trap"}
                    or _is_union_equipped_spell(card)
                )
            )

        opponent = opponent_of(context.player)
        candidates = [
            card
            for card in _cards(state, opponent, "spell_trap_zone")
            if is_eligible_spell_trap(card)
            and not is_own_nibelungs_ring(card, context.player)
        ] + [
            card
            for card in _cards(state, context.player, "spell_trap_zone")
            if is_eligible_spell_trap(card)
            and is_enemy_nibelungs_ring(card, context.player)
        ]
        if not candidates:
            return

        target_count = min(roll, len(candidates))
        if is_ai_controlled(state, context.player):
            sent = 0
            for card in candidates[:target_count]:
                card["face_down"] = False
                _move_to_grave(state, card["instance_id"])
                sent += 1
            if sent:
                change_life_points(state, context.player, sent * 1000)
            return

        state["pending_decision"] = {
            "type": "select_field_cards",
            "player": context.player,
            "source_instance_id": context.source_instance_id,
            "effect_card_id": "s-emergency-provisions",
            "min_count": target_count,
            "max_count": target_count,
            "target_mode": "field-spell-trap",
            "dice_roll": roll,
            "eligible_target_instance_ids": [
                card["instance_id"] for card in candidates
            ],
        }

    plain("s-emergency-provisions", emergency_provisions)

    # Song Bão: bỏ 1 lá, sau đó chọn tối đa 2 Lá Phép/Bẫy của đối thủ để phá hủy.
    def _twin_twisters_candidates(
        state: Mapping[str, Any], player: str
    ) -> list[dict[str, Any]]:
        opponent = opponent_of(player)
        return [
            card
            for card in _cards(state, opponent, "spell_trap_zone")
            if card and not is_own_nibelungs_ring(card, player)
        ] + [
            card
            for card in _cards(state, player, "spell_trap_zone")
            if card and is_enemy_nibelungs_ring(card, player)
        ]

    def twin_twisters(state: dict[str, Any], context: EffectContext) -> None:
        for target_id in context.target_instance_ids[:2]:
            if find_card(state, target_id):
                destroy_card(state, target_id, by_player=context.player)

    def twin_twisters_target_is_valid(
        state: dict[str, Any], target_id: str, context: EffectContext
    ) -> bool:
        if target_id == context.source_instance_id:
            return False
        found = find_card(state, target_id)
        if not found or found[1] != "spell_trap_zone":
            return False
        if found[0] == opponent_of(context.player):
            return (
                found[3].get("category") in {"spell", "trap"}
                and not is_own_nibelungs_ring(found[3], context.player)
            )
        if found[0] == context.player:
            return is_enemy_nibelungs_ring(found[3], context.player)
        return False

    def twin_twisters_can_activate(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        if not _twin_twisters_candidates(state, context.player):
            return False
        source = find_card(state, context.source_instance_id)
        required_hand = 2 if source and source[1] == "hand" else 1
        return len(_cards(state, context.player, "hand")) >= required_hand

    spell(
        "s-twin-twisters",
        twin_twisters,
        target_validator=twin_twisters_target_is_valid,
        condition=twin_twisters_can_activate,
    )

    # Vòng Tròn Phòng Thủ: tự kích hoạt khi nhận sát thương LP; kích hoạt tay đặt cờ miễn sát thương lượt này.
    plain(
        "s-ring-of-defense",
        lambda state, context: state.setdefault("battle", {}).update(
            {"damage_negated_player": context.player, "turn": state["turn"]}
        ),
        can_chain=False,
    )

    # Tráo Đổi Linh Hồn: Hiến tế quái thú đối thủ thay cho quái thú của mình.
    def soul_exchange(state: dict[str, Any], context: EffectContext) -> None:
        target_id = context.target_instance_ids[0]
        target = find_card(state, target_id)
        if not target or target[0] == context.player or target[1] != "monster_zone":
            return
        if is_equipped_with_nibelungs_ring(state, target_id):
            return
        target[3]["soul_exchange_owner"] = context.player
        target[3]["soul_exchange_turn"] = state["turn"]

    spell(
        "s-soul-exchange",
        soul_exchange,
        target_validator=lambda state, target, context: _target_in_zone(
            state,
            target,
            frozenset({"monster_zone"}),
            owner=opponent_of(context.player),
            category="monster",
            face_up=True,
        ),
        requires_target=True,
    )

    # s-graceful-dice — Xúc Xắc Thiên Thần: nhân ATK/DEF quái thú của bạn theo số nút xúc xắc.
    spell(
        "s-graceful-dice",
        lambda state, context: _apply_dice_stat_modifier(
            state, context, context.player, "multiply", rng
        ),
    )

    # t-skull-dice — Xúc Xắc Tiểu Quỷ: chia ATK/DEF quái thú đối thủ theo số nút xúc xắc.
    def skull_dice(state: dict[str, Any], context: EffectContext) -> None:
        _apply_dice_stat_modifier(
            state, context, opponent_of(context.player), "divide", rng
        )
        _move_to_grave(state, context.source_instance_id)

    registry.register(_trap_definition("t-skull-dice", skull_dice))

    # s-swords-of-revealing-light — Kiếm Ánh Sáng Tiết Lộ: lật ngửa quái thú úp của đối thủ và ở lại trên sân.
    def swords(state: dict[str, Any], context: EffectContext) -> None:
        for monster in _cards(state, opponent_of(context.player), "monster_zone"):
            if monster and monster.get("face_down", False):
                monster["face_down"] = False
                monster["position"] = "defense"

    plain("s-swords-of-revealing-light", swords, keep=True)

    # s-the-seal-of-orichalcos — Phong Ấn Orichalcos: đặt vào Ô Môi Trường, chỉ 1 người được kích hoạt trong trận, +500 ATK, không thể bị phá hủy.
    def orichalcos_condition(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        if state.get("orichalcos_activated"):
            return False
        for player_id in ("player", "ai"):
            for field_card in state["players"][player_id].get("field_zone", []):
                if (
                    field_card
                    and field_card.get("card_id") == "s-the-seal-of-orichalcos"
                ):
                    return False
        return state["players"][context.player].get("field_zone", [None])[0] is None

    def orichalcos_effect(state: dict[str, Any], context: EffectContext) -> None:
        state["orichalcos_activated"] = True
        state["orichalcos_controller"] = context.player

    plain(
        "s-the-seal-of-orichalcos",
        orichalcos_effect,
        keep=True,
        condition=orichalcos_condition,
        destination_zone="field_zone",
    )

    # s-dark-magic-curtain — Bức Màn Ma Thuật Bóng Tối: Triệu hồi Đặc biệt Dark Magician hoặc Dark Magician Girl từ Bộ bài.
    def curtain_condition(state: Mapping[str, Any], context: EffectContext) -> bool:
        return _empty_monster_zone(state, context.player) is not None and any(
            card.get("card_id") in {"m-dark-magician", "m-dark-magician-girl"}
            for card in _cards(state, context.player, "deck")
        )

    def dark_magic_curtain(state: dict[str, Any], context: EffectContext) -> None:
        card = next(
            (
                card
                for card in _cards(state, context.player, "deck")
                if card.get("card_id") in {"m-dark-magician", "m-dark-magician-girl"}
            ),
            None,
        )
        if card:
            _special_summon(state, context.player, card["instance_id"])

    spell("s-dark-magic-curtain", dark_magic_curtain, condition=curtain_condition)

    # s-sages-stone — Đá Hiền Triết: khi có Dark Magician Girl ngửa, Triệu hồi Đặc biệt Dark Magician.
    def sages_condition(state: Mapping[str, Any], context: EffectContext) -> bool:
        return (
            _face_up_monster(state, context.player, "m-dark-magician-girl")
            and _empty_monster_zone(state, context.player) is not None
            and any(
                card.get("card_id") == "m-dark-magician"
                for zone in ("hand", "deck")
                for card in _cards(state, context.player, zone)
            )
        )

    def sages_stone(state: dict[str, Any], context: EffectContext) -> None:
        card = next(
            (
                card
                for zone in ("hand", "deck")
                for card in _cards(state, context.player, zone)
                if card.get("card_id") == "m-dark-magician"
            ),
            None,
        )
        if card:
            _special_summon(state, context.player, card["instance_id"])

    spell("s-sages-stone", sages_stone, condition=sages_condition)

    # s-the-flute-of-summoning-dragon — Cây Sáo Gọi Rồng: có Thủ Lĩnh Rồng trên sân thì được Triệu hồi Đặc biệt tối đa 2 Rồng từ tay trong lượt.
    def flute_condition(state: Mapping[str, Any], context: EffectContext) -> bool:
        has_lord = any(
            card
            and (card.get("clone_dragon_copied_card_id") or card.get("card_id")) == "m-lord-of-d"
            and not card.get("face_down", False)
            and not card.get("monster_effects_negated", False)
            for card in _cards(state, context.player, "monster_zone")
        )
        if not has_lord or _empty_monster_zone(state, context.player) is None:
            return False
        if is_ai_controlled(state, context.player):
            return any(
                card and _is_dragon(card) and _can_be_special_summoned(card)
                for card in _cards(state, context.player, "hand")
            )
        return True

    def flute(state: dict[str, Any], context: EffectContext) -> None:
        if is_ai_controlled(state, context.player):
            summoned = 0
            for card in list(_cards(state, context.player, "hand")):
                if summoned == 2 or _empty_monster_zone(state, context.player) is None:
                    break
                if (
                    _is_dragon(card)
                    and _can_be_special_summoned(card)
                    and _special_summon(
                        state, context.player, card["instance_id"]
                    )
                ):
                    summoned += 1
            return
        flute_map = state.setdefault(
            "flute_dragon_summons",
            {
                "player": {"turn": 0, "remaining": 0},
                "ai": {"turn": 0, "remaining": 0},
            },
        )
        entry = flute_map.get(context.player) or {"turn": 0, "remaining": 0}
        prev_rem = (
            int(entry.get("remaining", 0))
            if entry.get("turn") == state["turn"]
            else 0
        )
        flute_map[context.player] = {
            "turn": state["turn"],
            "remaining": prev_rem + 2,
        }

    spell("s-the-flute-of-summoning-dragon", flute, condition=flute_condition)

    # s-summon-dice — Xúc Xắc Triệu Hồi: trả 500 LP (LP > 500), mỗi lượt 1 lần; tung xúc xắc 6 mặt để Triệu hồi Đặc biệt 1 quái thú (tùy chọn).
    def summon_dice_condition(state: Mapping[str, Any], context: EffectContext) -> bool:
        return (
            state["players"][context.player]["lp"] > 500
            and _empty_monster_zone(state, context.player) is not None
            and state.get("effect_uses", {}).get(f"{context.player}:s-summon-dice")
            != state["turn"]
        )

    def summon_dice_on_activate(state: dict[str, Any], context: EffectContext) -> None:
        state.setdefault("effect_uses", {})[f"{context.player}:s-summon-dice"] = state["turn"]
        change_life_points(state, context.player, -500, is_cost=True)

    def summon_dice(state: dict[str, Any], context: EffectContext) -> None:
        if state.get("over"):
            return
        forced_roll = state.pop("next_summon_dice_roll", None)
        roll = (
            int(forced_roll)
            if isinstance(forced_roll, int) and 1 <= forced_roll <= 6
            else int(rng() * 6) + 1
        )
        _record_dice_roll(state, context, roll)
        if _empty_monster_zone(state, context.player) is None:
            return
        eligible_targets: list[tuple[str, dict[str, Any]]] = []
        if roll in {1, 2}:
            eligible_targets = [
                ("deck", card)
                for card in _cards(state, context.player, "deck")
                if card.get("category") == "monster"
                and int(card.get("level") or 0) <= 4
                and _can_be_special_summoned(card)
            ]
        elif roll in {3, 4}:
            eligible_targets = [
                ("graveyard", card)
                for card in _cards(state, context.player, "graveyard")
                if card.get("category") in {"monster", "fusion"}
                and _can_be_special_summoned(card)
            ]
        else:
            eligible_targets = [
                (zone, card)
                for zone in ("deck", "hand")
                for card in _cards(state, context.player, zone)
                if card.get("category") == "monster"
                and int(card.get("level") or 0) >= 5
                and _can_be_special_summoned(card)
            ]
        if not eligible_targets:
            return
        if is_ai_controlled(state, context.player):
            best_zone, best_card = max(
                eligible_targets,
                key=lambda item: (int(item[1].get("atk") or 0), int(item[1].get("level") or 0)),
            )
            if _special_summon(state, context.player, best_card["instance_id"]):
                summoned = find_card(state, best_card["instance_id"])
                if summoned and summoned[1] == "monster_zone":
                    summoned[3]["allow_position_change_on_summon_turn"] = True
                if best_zone == "deck":
                    random.shuffle(_cards(state, context.player, "deck"))
            return
        state["pending_decision"] = {
            "type": "select_deck_card",
            "player": context.player,
            "source_instance_id": context.source_instance_id,
            "effect_card_id": "s-summon-dice",
            "dice_roll": roll,
            "min_count": 0,
            "max_count": 1,
            "target_mode": "summon-dice-summon",
            "eligible_target_instance_ids": [
                card["instance_id"] for _, card in eligible_targets
            ],
            "eligible_cards": [
                {
                    "instance_id": card["instance_id"],
                    "card_id": card["card_id"],
                    "name": card.get("name", card["card_id"]),
                    "zone": zone,
                }
                for zone, card in eligible_targets
            ],
        }

    spell(
        "s-summon-dice",
        summon_dice,
        condition=summon_dice_condition,
        on_activate=summon_dice_on_activate,
    )

    # s-the-melody-of-awakening-dragon — Giai Điệu Đánh Thức Rồng: trả 1000 LP (LP > 1000) và chọn tối đa 2 Rồng từ Bộ bài / tay.
    def melody_condition(state: Mapping[str, Any], context: EffectContext) -> bool:
        return (
            state["players"][context.player]["lp"] > 1000
            and sum(
                1
                for zone in ("hand", "deck")
                for card in _cards(state, context.player, zone)
                if _is_dragon(card) and _can_be_special_summoned(card)
            )
            >= 1
            and sum(
                card is None
                for card in _cards(state, context.player, "monster_zone")
            )
            >= 1
        )

    def melody(state: dict[str, Any], context: EffectContext) -> None:
        if state.get("over"):
            return
        empty_slots = sum(
            card is None
            for card in _cards(state, context.player, "monster_zone")
        )
        if empty_slots <= 0:
            return
        eligible_targets = [
            (zone, card)
            for zone in ("deck", "hand")
            for card in _cards(state, context.player, zone)
            if _is_dragon(card) and _can_be_special_summoned(card)
        ]
        if not eligible_targets:
            return
        max_summon = min(2, empty_slots, len(eligible_targets))
        if is_ai_controlled(state, context.player):
            summoned = 0
            pulled_from_deck = False
            for zone, card in eligible_targets:
                if summoned >= max_summon or state.get("over"):
                    break
                if _special_summon(state, context.player, card["instance_id"]):
                    summoned_card = find_card(state, card["instance_id"])
                    if summoned_card:
                        summoned_card[3]["cannot_attack_turn"] = state["turn"]
                        summoned_card[3]["cannot_attack_reason"] = "melody-awakening"
                    if zone == "deck":
                        pulled_from_deck = True
                    summoned += 1
            if pulled_from_deck:
                random.shuffle(_cards(state, context.player, "deck"))
            return
        state["pending_decision"] = {
            "type": "select_deck_card",
            "player": context.player,
            "source_instance_id": context.source_instance_id,
            "effect_card_id": "s-the-melody-of-awakening-dragon",
            "min_count": 0,
            "max_count": max_summon,
            "target_mode": "melody-awakening-dragon-summon",
            "eligible_target_instance_ids": [
                card["instance_id"] for _, card in eligible_targets
            ],
            "eligible_cards": [
                {
                    "instance_id": card["instance_id"],
                    "card_id": card["card_id"],
                    "name": card.get("name", card["card_id"]),
                    "zone": zone,
                }
                for zone, card in eligible_targets
            ],
        }

    spell(
        "s-the-melody-of-awakening-dragon",
        melody,
        condition=melody_condition,
        on_activate=lambda state, context: change_life_points(
            state, context.player, -1000, is_cost=True
        ),
    )

    # s-bond-between-teacher-and-student — Tình Thầy Trò: có Dark Magician thì Triệu hồi Dark Magician Girl và đặt bài hỗ trợ phù hợp.
    def bond_condition(state: Mapping[str, Any], context: EffectContext) -> bool:
        return (
            _face_up_monster(state, context.player, "m-dark-magician")
            and _empty_monster_zone(state, context.player) is not None
            and any(
                card.get("card_id") == "m-dark-magician-girl"
                for zone in ("hand", "deck", "graveyard")
                for card in _cards(state, context.player, zone)
            )
        )

    def bond(state: dict[str, Any], context: EffectContext) -> None:
        card = next(
            (
                card
                for zone in ("hand", "deck", "graveyard")
                for card in _cards(state, context.player, zone)
                if card.get("card_id") == "m-dark-magician-girl"
            ),
            None,
        )
        if card:
            _special_summon(state, context.player, card["instance_id"])
        settable_ids = {
            "s-thousand-knives",
            "s-dark-burning-attack",
            "s-dark-burning-magic",
            "s-dark-magic-twin-burst",
            "s-dark-magic-attack",
        }
        zone_index = next(
            (
                index
                for index, current in enumerate(
                    _cards(state, context.player, "spell_trap_zone")
                )
                if current is None
            ),
            None,
        )
        settable = next(
            (
                card
                for card in _cards(state, context.player, "deck")
                if card.get("card_id") in settable_ids
            ),
            None,
        )
        if zone_index is not None and settable:
            set_card = move_card(
                state,
                settable["instance_id"],
                context.player,
                "spell_trap_zone",
                destination_index=zone_index,
            )
            set_card["face_down"] = True
            set_card["set_turn"] = state["turn"]

    spell("s-bond-between-teacher-and-student", bond, condition=bond_condition)

    # s-bond-between-teacher-and-student (Mộ): loại bỏ lá này để bảo vệ các Pháp sư Bóng Tối đến hết lượt.
    def bond_graveyard_condition(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        return any(
            card
            and card.get("card_id")
            in {"m-dark-magician", "m-dark-magician-girl"}
            for card in _cards(state, context.player, "monster_zone")
        )

    def bond_graveyard(state: dict[str, Any], context: EffectContext) -> None:
        source = find_card(state, context.source_instance_id)
        if source and source[3]:
            record_grave_reveal_event(
                state, context.player, source[3], operation="banish"
            )
        move_card(
            state,
            context.source_instance_id,
            context.player,
            "banished",
        )
        protection = state.setdefault("card_effect_protection", {})
        for monster in _cards(state, context.player, "monster_zone"):
            if (
                monster
                and monster.get("card_id")
                in {"m-dark-magician", "m-dark-magician-girl"}
            ):
                protection[monster["instance_id"]] = state["turn"]

    registry.register(
        EffectDefinition(
            card_id="s-bond-between-teacher-and-student",
            effect_id="graveyard-protection",
            effect_type="activated",
            speed=2,
            resolve=bond_graveyard,
            can_activate=bond_graveyard_condition,
            source_zones=frozenset({"graveyard"}),
            can_chain=True,
        )
    )

    # s-dark-magic-attack — Đòn Tấn Công Ma Thuật Bóng Tối: cần Dark Magician; phá hủy hàng sau đối thủ.
    spell(
        "s-dark-magic-attack",
        lambda state, context: _destroy_backrow(
            state, opponent_of(context.player), by_player=context.player
        ),
        condition=lambda state, context: (
            _condition_face_up(state, context, "m-dark-magician")
            and any(_cards(state, opponent_of(context.player), "spell_trap_zone"))
        ),
    )

    # s-dark-burning-attack — Đòn Thiêu Đốt Bóng Tối: cần Dark Magician Girl; phá hủy quái thú đối thủ.
    spell(
        "s-dark-burning-attack",
        lambda state, context: _destroy_monsters(
            state, opponent_of(context.player), context.player
        ),
        condition=lambda state, context: (
            _condition_face_up(state, context, "m-dark-magician-girl")
            and any(_cards(state, opponent_of(context.player), "monster_zone"))
        ),
    )

    # s-dark-burning-magic — Năng Lượng Hủy Diệt: cần cả Phù Thủy Bóng Đêm và Nữ Phù Thủy Bóng Đêm ngửa; phá hủy toàn bộ bài trên sân đối thủ.
    def dark_burning_magic_condition(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        opponent = opponent_of(context.player)
        if not (
            _face_up_monster(state, context.player, "m-dark-magician")
            and _face_up_monster(state, context.player, "m-dark-magician-girl")
        ):
            return False
        return (
            any(c is not None for c in _cards(state, opponent, "monster_zone"))
            or any(c is not None for c in _cards(state, opponent, "spell_trap_zone"))
            or any(c is not None for c in _cards(state, opponent, "field_zone"))
        )

    def dark_burning_magic(state: dict[str, Any], context: EffectContext) -> None:
        opponent = opponent_of(context.player)
        my_mon = _cards(state, context.player, "monster_zone")
        dm_idx, dm_id = next(
            (
                (i, c["instance_id"])
                for i, c in enumerate(my_mon)
                if c and not c.get("face_down", False) and c.get("card_id") == "m-dark-magician"
            ),
            (-1, None),
        )
        dmg_idx, dmg_id = next(
            (
                (i, c["instance_id"])
                for i, c in enumerate(my_mon)
                if c and not c.get("face_down", False) and c.get("card_id") == "m-dark-magician-girl"
            ),
            (-1, None),
        )
        destroyed_mon_ids: list[str] = []
        destroyed_st_ids: list[str] = []
        destroyed_field_ids: list[str] = []

        if not _is_protected(state, opponent, context.player):
            for card in list(_cards(state, opponent, "monster_zone")):
                if card and destroy_card(state, card["instance_id"], by_player=context.player):
                    destroyed_mon_ids.append(card["instance_id"])
        for card in list(_cards(state, opponent, "spell_trap_zone")):
            if card and destroy_card(state, card["instance_id"], by_player=context.player):
                destroyed_st_ids.append(card["instance_id"])
        for card in list(_cards(state, opponent, "field_zone")):
            if card and destroy_card(state, card["instance_id"], by_player=context.player):
                destroyed_field_ids.append(card["instance_id"])

        seq = int(state.get("dark_burning_magic_seq") or 0) + 1
        state["dark_burning_magic_seq"] = seq
        events = state.setdefault("last_dark_burning_magic_events", [])
        events.append(
            {
                "seq": seq,
                "player": context.player,
                "source_instance_id": context.source_instance_id,
                "dm_instance_id": dm_id,
                "dm_zone_index": dm_idx,
                "dmg_instance_id": dmg_id,
                "dmg_zone_index": dmg_idx,
                "target_player": opponent,
                "destroyed_monster_ids": destroyed_mon_ids,
                "destroyed_st_ids": destroyed_st_ids,
                "destroyed_field_ids": destroyed_field_ids,
            }
        )
        if len(events) > 8:
            del events[:-8]

    registry.register(
        EffectDefinition(
            card_id="s-dark-burning-magic",
            effect_id="activate",
            effect_type="activated",
            speed=2,
            can_chain=True,
            resolve=dark_burning_magic,
            can_activate=dark_burning_magic_condition,
            source_zones=frozenset({"hand", "spell_trap_zone"}),
            phases=frozenset({"draw", "standby", "main1", "battle", "main2", "end"}),
            requires_target=False,
            move_source_on_activation=True,
            discard_source_after_resolution=True,
        )
    )

    # s-burst-stream-of-destruction — Đạn Pháo Rồng Trắng: cần Blue-Eyes; phá hủy quái thú đối thủ và Blue-Eyes không thể tấn công.
    def burst_stream(state: dict[str, Any], context: EffectContext) -> None:
        opponent = opponent_of(context.player)
        be_id = None
        be_idx = -1
        for idx, monster in enumerate(_cards(state, context.player, "monster_zone")):
            if (
                monster
                and not monster.get("face_down", False)
                and (monster.get("clone_dragon_copied_card_id") or monster.get("card_id"))
                in {"m-blue-eyes-white-dragon", "m-blue-eyes-alternative-white-dragon"}
            ):
                be_id = monster.get("instance_id")
                be_idx = idx
                break
        pre_opp_mon_ids = [
            m["instance_id"]
            for m in _cards(state, opponent, "monster_zone")
            if m and m.get("instance_id")
        ]
        _destroy_monsters(state, opponent, context.player)
        post_opp_mon_ids = {
            m["instance_id"]
            for m in _cards(state, opponent, "monster_zone")
            if m and m.get("instance_id")
        }
        destroyed_mon_ids = [
            mid for mid in pre_opp_mon_ids if mid not in post_opp_mon_ids
        ]
        for monster in _cards(state, context.player, "monster_zone"):
            if monster and (
                monster.get("clone_dragon_copied_card_id") or monster.get("card_id")
            ) in {
                "m-blue-eyes-white-dragon",
                "m-blue-eyes-alternative-white-dragon",
            }:
                monster["cannot_attack_turn"] = state["turn"]
        seq = int(state.get("burst_stream_seq") or 0) + 1
        state["burst_stream_seq"] = seq
        bs_events = state.setdefault("last_burst_stream_events", [])
        bs_events.append(
            {
                "seq": seq,
                "player": context.player,
                "source_instance_id": context.source_instance_id,
                "blue_eyes_instance_id": be_id,
                "blue_eyes_zone_index": be_idx,
                "target_player": opponent,
                "destroyed_monster_ids": destroyed_mon_ids,
            }
        )
        if len(bs_events) > 8:
            del bs_events[:-8]

    spell(
        "s-burst-stream-of-destruction",
        burst_stream,
        condition=lambda state, context: (
            _condition_face_up(
                state, context, "m-blue-eyes-white-dragon"
            )
            and any(_cards(state, opponent_of(context.player), "monster_zone"))
        ),
    )

    # s-divine-shield — Khiên Thần Bảo Hộ: bảo vệ quái thú của bạn khỏi phá hủy bởi chiến đấu & hiệu ứng trong lượt này.
    def divine_shield(state: dict[str, Any], context: EffectContext) -> None:
        state.setdefault("effect_protection", {})[context.player] = state["turn"]
        state.setdefault("battle_destruction_protection", {})[
            context.player
        ] = state["turn"]

    def divine_shield_attack_condition(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        source = find_card(state, context.source_instance_id)
        attacking_player = context.payload.get("attacker_player")
        return bool(
            source
            and source[0] == context.player
            and source[1] == "spell_trap_zone"
            and source[3].get("face_down", False)
            and source[3].get("set_turn", 0) < state["turn"]
            and attacking_player == opponent_of(context.player)
            and any(_cards(state, context.player, "monster_zone"))
            and not is_battle_destruction_protected(state, context.player)
        )

    def divine_shield_attack_resolve(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        source = find_card(state, context.source_instance_id)
        if source:
            source[3]["face_down"] = False
        divine_shield(state, context)
        _move_to_grave(state, context.source_instance_id)

    plain("s-divine-shield", divine_shield)
    registry.register(
        EffectDefinition(
            card_id="s-divine-shield",
            effect_id="attack",
            effect_type="trigger",
            speed=2,
            resolve=divine_shield_attack_resolve,
            can_activate=divine_shield_attack_condition,
            source_zones=frozenset({"spell_trap_zone"}),
            phases=frozenset({"battle"}),
            can_chain=True,
        )
    )

    # s-rain-of-mercy — Mưa Ân Huệ: ở lại ngửa và hồi 1000 LP cho chủ bài trong Standby Phase của họ.
    plain("s-rain-of-mercy", lambda _state, _context: None, keep=True)

    # s-dangerous-machine-type-6 — Cỗ Máy Nguy Hiểm Loại 6: ở lại ngửa và tung xúc xắc mỗi Standby Phase kế tiếp của chủ bài.
    plain("s-dangerous-machine-type-6", lambda _state, _context: None, keep=True)

    # s-counterbalance-card — Ma Thuật Hiến Tế Công Bằng: ở lại ngửa và gửi bài trên cùng Bộ bài đối thủ xuống Mộ trong Standby Phase của họ.
    plain("s-counterbalance-card", lambda _state, _context: None, keep=True)

    # s-soul-absorption — Hấp Thụ Linh Hồn: chỉ bắt đầu hồi LP khi lá này đã ngửa và Chain Link kích hoạt được giải quyết.
    def soul_absorption(state: dict[str, Any], context: EffectContext) -> None:
        source = find_card(state, context.source_instance_id)
        if source and source[1] == "spell_trap_zone":
            source[3]["effect_active"] = True

    def prepare_soul_absorption(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        source = find_card(state, context.source_instance_id)
        if source and source[1] == "spell_trap_zone":
            source[3]["effect_active"] = False

    spell(
        "s-soul-absorption",
        soul_absorption,
        keep_on_field=True,
        on_activate=prepare_soul_absorption,
    )

    # Dung Hợp Đa Chiều: trả 2000 LP để mở chọn quái thú bị loại bỏ; đối thủ đủ điều kiện sẽ được hỏi có muốn dùng cùng không.
    def _dimension_fusion_candidates(
        state: Mapping[str, Any], player: str
    ) -> list[dict[str, Any]]:
        return [
            card
            for card in _cards(state, player, "banished")
            if card
            and card.get("category") in {"monster", "fusion"}
            and _can_be_special_summoned(card)
        ]

    def dimension_fusion_condition(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        return (
            state["players"][context.player]["lp"] >= 2000
            and _empty_monster_zone(state, context.player) is not None
            and bool(_dimension_fusion_candidates(state, context.player))
        )

    def dimension_fusion(state: dict[str, Any], context: EffectContext) -> None:
        candidates = _dimension_fusion_candidates(state, context.player)
        empty_count = sum(
            1
            for slot in _cards(state, context.player, "monster_zone")
            if slot is None
        )
        if empty_count <= 0 or not candidates:
            return
        state["pending_decision"] = {
            "type": "dimension_fusion_select",
            "player": context.player,
            "activator": context.player,
            "effect_card_id": "s-dimension-fusion",
            "source_instance_id": context.source_instance_id,
            "min_count": 1,
            "max_count": min(empty_count, len(candidates)),
            "eligible_target_instance_ids": [c["instance_id"] for c in candidates],
            "eligible_cards": [deepcopy(c) for c in candidates],
            "stage": "activator",
        }

    spell(
        "s-dimension-fusion",
        dimension_fusion,
        condition=dimension_fusion_condition,
        on_activate=lambda state, context: change_life_points(
            state, context.player, -2000, is_cost=True
        ),
    )

    _register_targeted_effects(registry)
    _register_normal_traps(registry)
    _register_counter_traps(registry)
    _register_attack_traps(registry, rng)
    _register_cloning_trap(registry)
    _register_equip_spells(registry)
    return registry


def _register_equip_spells(registry: EffectRegistry) -> None:
    def register(
        card_id: str,
        *,
        atk: int = 0,
        defense: int = 0,
        allowed_targets: frozenset[str] | None = None,
        target_side: str = "self",
    ) -> None:
        def target_is_valid(
            state: Mapping[str, Any], target_id: str, context: EffectContext
        ) -> bool:
            found = find_card(state, target_id)
            if (
                not found
                or (
                    target_side == "self"
                    and found[0] != context.player
                )
                or (
                    target_side == "opponent"
                    and found[0] != opponent_of(context.player)
                )
                or found[1] != "monster_zone"
                or found[3].get("category") not in {"monster", "fusion"}
                or found[3].get("face_down", False)
            ):
                return False
            return allowed_targets is None or found[3].get("card_id") in allowed_targets

        def equip(state: dict[str, Any], context: EffectContext) -> None:
            target_id = context.target_instance_ids[0]
            source = find_card(state, context.source_instance_id)
            if not source or source[1] != "spell_trap_zone":
                return
            source[3]["target_instance_id"] = target_id
            if atk:
                updated = add_stat_modifier(
                    state,
                    target_instance_id=target_id,
                    source_instance_id=context.source_instance_id,
                    source_card_id=context.card_id,
                    owner=context.player,
                    stat="atk",
                    operation="increase",
                    value=atk,
                    duration={
                        "type": "source_leaves_field",
                        "source_instance_id": context.source_instance_id,
                    },
                )
                _replace_state(state, updated)
            if defense:
                updated = add_stat_modifier(
                    state,
                    target_instance_id=target_id,
                    source_instance_id=context.source_instance_id,
                    source_card_id=context.card_id,
                    owner=context.player,
                    stat="def",
                    operation="increase",
                    value=defense,
                    duration={
                        "type": "source_leaves_field",
                        "source_instance_id": context.source_instance_id,
                    },
                )
                _replace_state(state, updated)

        # Trang Bị chỉ được kích hoạt khi có quái thú ngửa phù hợp làm mục tiêu.
        registry.register(
            _spell_definition(
                card_id,
                equip,
                target_validator=target_is_valid,
                requires_target=True,
                keep_on_field=True,
            )
        )

    # Sừng Kỳ Lân: tăng 700 ATK và 700 DEF cho quái thú được trang bị.
    register("s-horn-of-the-unicorn", atk=700, defense=700, target_side="any")

    # Quyển Sách Ma Thuật: chỉ trang bị cho Dark Magician hoặc Dark Magician Girl, tăng 700 ATK.
    register(
        "s-magic-formula",
        atk=700,
        allowed_targets=frozenset(
            {"m-dark-magician", "m-dark-magician-girl"}
        ),
    )

    # Kiếm Bướm Elma: tăng 300 ATK cho quái thú được trang bị.
    register("s-butterfly-dagger-elma", atk=300, target_side="any")

    # Mặt Nạ Chú Hồn: quái thú được trang bị không thể tấn công.
    register("s-mask-of-the-accursed", target_side="opponent")

    # Chiếc Nhẫn Của Nibelung: đặt sang Vùng Phép & Bẫy đối thủ, trói quái thú đối thủ, có thể rút 5 lá.
    def nibelungs_ring_target_is_valid(
        state: Mapping[str, Any], target_id: str, context: EffectContext
    ) -> bool:
        found = find_card(state, target_id)
        return bool(
            found
            and found[0] == opponent_of(context.player)
            and found[1] == "monster_zone"
            and found[3].get("category") in {"monster", "fusion"}
            and not found[3].get("face_down", False)
        )

    def nibelungs_ring_can_activate(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        return any(
            slot is None
            for slot in _cards(state, opponent_of(context.player), "spell_trap_zone")
        )

    def nibelungs_ring(state: dict[str, Any], context: EffectContext) -> None:
        target_id = context.target_instance_ids[0]
        source = find_card(state, context.source_instance_id)
        if not source or source[1] != "spell_trap_zone":
            return
        source[3]["target_instance_id"] = target_id
        source[3]["nibelung_activator"] = context.player
        deck_count = len(_cards(state, context.player, "deck"))
        if deck_count > 0:
            if is_ai_controlled(state, context.player):
                _draw(state, context.player, min(5, deck_count))
            else:
                state["pending_decision"] = {
                    "type": "nibelung_draw_offer",
                    "player": context.player,
                    "source_instance_id": context.source_instance_id,
                    "effect_card_id": NIBELUNGS_RING_ID,
                    "max_draw": min(5, deck_count),
                }

    registry.register(
        _spell_definition(
            NIBELUNGS_RING_ID,
            nibelungs_ring,
            target_validator=nibelungs_ring_target_is_valid,
            condition=nibelungs_ring_can_activate,
            requires_target=True,
            keep_on_field=True,
        )
    )

    # Kiếm Chấp Niệm: tăng 500 ATK và 500 DEF cho quái thú được trang bị.
    register("s-sword-of-deep-seated", atk=500, defense=500)


def _register_targeted_effects(registry: EffectRegistry) -> None:
    def register(
        card_id: str,
        action: EffectAction,
        validator: Callable[[Mapping[str, Any], str, EffectContext], bool],
        *,
        condition: Callable[[Mapping[str, Any], EffectContext], bool] | None = None,
        on_activate: Callable[[dict[str, Any], EffectContext], None] | None = None,
    ) -> None:
        registry.register(
            _spell_definition(
                card_id,
                action,
                condition=condition,
                on_activate=on_activate,
                target_validator=validator,
                requires_target=True,
            )
        )

    # s-monster-reborn — Hồi Sinh Quái Thú: Triệu hồi Đặc biệt 1 quái thú từ Mộ của một trong hai người chơi.
    def monster_reborn_effect(state: dict[str, Any], context: EffectContext) -> None:
        target_found = _target(state, context)
        target_id = target_found[3]["instance_id"]
        grave_owner = target_found[0]
        predicted_slot = _empty_monster_zone(state, context.player)
        summoned_ok = _special_summon(state, context.player, target_id)
        revived = find_card(state, target_id)
        if summoned_ok and revived and revived[1] == "monster_zone":
            revived[3]["allow_position_change_on_summon_turn"] = True
        if summoned_ok or (
            predicted_slot is not None
            and any(
                entry.get("target_instance_id") == target_id
                for entry in state.get("last_slifer_triggers", [])
            )
        ):
            seq = int(state.get("reborn_event_seq") or 0) + 1
            state["reborn_event_seq"] = seq
            zone_index = (
                revived[2]
                if revived and revived[1] == "monster_zone"
                else predicted_slot
            )
            event_card = deepcopy(
                revived[3] if revived else target_found[3]
            )
            events = state.setdefault("last_reborn_events", [])
            events.append(
                {
                    "seq": seq,
                    "player": context.player,
                    "source_instance_id": context.source_instance_id,
                    "source_card_id": "s-monster-reborn",
                    "target_instance_id": target_id,
                    "grave_owner": grave_owner,
                    "zone_index": zone_index if zone_index is not None else 2,
                    "card": event_card,
                }
            )
            if len(events) > 8:
                del events[:-8]

    register(
        "s-monster-reborn",
        monster_reborn_effect,
        lambda state, target, _context: _special_summon_target_in_zone(
            state, target, frozenset({"graveyard"})
        )
        and _empty_monster_zone(state, _context.player) is not None,
    )

    # s-return-of-the-dragon-lords — Hồi Sinh Chúa Tể Rồng: Triệu hồi Đặc biệt Rồng Cấp 7 hoặc 8 của bạn từ Mộ.
    register(
        "s-return-of-the-dragon-lords",
        lambda state, context: _special_summon(
            state, context.player, _target(state, context)[3]["instance_id"]
        ),
        lambda state, target, context: (
            _special_summon_target_in_zone(
                state,
                target,
                frozenset({"graveyard"}),
                owner=context.player,
            )
            and _is_dragon(find_card(state, target)[3])
            and _level(find_card(state, target)[3]) in {7, 8}
            and _empty_monster_zone(state, context.player) is not None
        ),
    )

    # s-a-wingbeat-of-giant-dragon — Cánh Đập Của Rồng Khổng Lồ: trả Rồng Cấp 5 trở lên về tay để phá hủy hàng sau đối thủ.
    def wingbeat(state: dict[str, Any], context: EffectContext) -> None:
        found = _target(state, context)
        dragon_id = found[3]["instance_id"]
        move_card(state, dragon_id, context.player, "hand")
        _destroy_backrow(state, opponent_of(context.player), by_player=context.player)

    register(
        "s-a-wingbeat-of-giant-dragon",
        wingbeat,
        lambda state, target, context: (
            _target_in_zone(
                state,
                target,
                frozenset({"monster_zone"}),
                owner=context.player,
                category="monster",
                face_up=True,
            )
            and _is_dragon(find_card(state, target)[3])
            and _level(find_card(state, target)[3]) >= 5
        ),
    )

    # s-diffusion-wave-motion — Sóng Khuếch Tán: trả 1000 LP, phá hủy quái thú đối thủ và gây sát thương bằng một nửa ATK.
    def diffusion_condition(state: Mapping[str, Any], context: EffectContext) -> bool:
        return state["players"][context.player]["lp"] >= 1000

    def diffusion(state: dict[str, Any], context: EffectContext) -> None:
        if state.get("over"):
            return
        opponent = opponent_of(context.player)
        destroyed_ids: list[str] = []
        total_damage = 0
        for monster in list(_cards(state, opponent, "monster_zone")):
            if monster:
                atk = current_stats(state, monster["instance_id"])["atk"]
                destroyed = destroy_card(
                    state, monster["instance_id"], by_player=context.player
                )
                if destroyed:
                    destroyed_ids.append(monster["instance_id"])
                    dmg = max(0, atk) // 2
                    total_damage += dmg
                    change_life_points(state, opponent, -dmg)
        seq = int(state.get("diffusion_seq") or 0) + 1
        state["diffusion_seq"] = seq
        events = state.setdefault("last_diffusion_events", [])
        events.append(
            {
                "seq": seq,
                "player": context.player,
                "source_instance_id": context.source_instance_id,
                "target_instance_id": (
                    context.target_instance_ids[0]
                    if context.target_instance_ids
                    else None
                ),
                "destroyed_instance_ids": destroyed_ids,
                "total_damage": total_damage,
            }
        )
        del events[:-8]

    register(
        "s-diffusion-wave-motion",
        diffusion,
        lambda state, target, context: (
            _target_in_zone(
                state,
                target,
                frozenset({"monster_zone"}),
                owner=context.player,
                category="monster",
                face_up=True,
            )
            and _is_spellcaster(find_card(state, target)[3])
            and _level(find_card(state, target)[3]) >= 7
        ),
        condition=diffusion_condition,
        on_activate=lambda state, context: change_life_points(
            state, context.player, -1000, is_cost=True
        ),
    )

    # s-change-of-heart và s-brain-control — Đổi Ý và Điều Khiển Tâm Trí: chiếm quyền điều khiển quái thú đối thủ đến hết lượt.
    def take_control(state: dict[str, Any], context: EffectContext) -> None:
        found = _target(state, context)
        if (
            found[1] != "monster_zone"
            or found[0] != opponent_of(context.player)
            or is_equipped_with_nibelungs_ring(state, found[3].get("instance_id"))
        ):
            return
        zone_index = found[2]
        card = found[3]
        free_index = _empty_monster_zone(state, context.player)
        if free_index is None:
            return
        origin = opponent_of(context.player)
        move_card(
            state,
            card["instance_id"],
            context.player,
            "monster_zone",
            destination_index=free_index,
        )
        card["temporary_control"] = {
            "return_to": origin,
            "zone_index": zone_index,
            "turn": state["turn"],
        }

    register(
        "s-change-of-heart",
        take_control,
        lambda state, target, context: _target_in_zone(
            state,
            target,
            frozenset({"monster_zone"}),
            owner=opponent_of(context.player),
            category="monster",
        )
        and not _is_protected(
            state, opponent_of(context.player), context.player
        )
        and _empty_monster_zone(state, context.player) is not None,
    )
    register(
        "s-brain-control",
        take_control,
        lambda state, target, context: _target_in_zone(
            state,
            target,
            frozenset({"monster_zone"}),
            owner=opponent_of(context.player),
            category="monster",
            face_up=True,
        )
        and not _is_protected(
            state, opponent_of(context.player), context.player
        )
        and _empty_monster_zone(state, context.player) is not None,
    )

    def destroy_target(state: dict[str, Any], context: EffectContext) -> None:
        found = _target(state, context)
        if found[1] not in {"monster_zone", "spell_trap_zone", "field_zone"}:
            return
        if found[1] != "monster_zone" or not _is_protected(
            state, found[0], context.player
        ):
            destroy_card(
                state, found[3]["instance_id"], by_player=context.player
            )

    # s-thousand-knives — Ngàn Lưỡi Dao Găm: cần Dark Magician ngửa; 1 quái thú đối thủ tự phá hủy luôn, >=2 quái thú mở popup chọn 1 con.
    def _record_thousand_knives_event(
        state: dict[str, Any],
        player: str,
        source_instance_id: str,
        target_player: str,
        target_zone_index: int,
        target_card: dict[str, Any],
    ) -> None:
        seq = int(state.get("thousand_knives_seq") or 0) + 1
        state["thousand_knives_seq"] = seq
        events = state.setdefault("last_thousand_knives_events", [])
        events.append(
            {
                "seq": seq,
                "player": player,
                "source_instance_id": source_instance_id,
                "target_player": target_player,
                "target_zone_index": target_zone_index,
                "target_instance_id": target_card.get("instance_id"),
                "destroyed_card": deepcopy(target_card),
            }
        )
        if len(events) > 8:
            del events[:-8]

    def thousand_knives_condition(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        opponent = opponent_of(context.player)
        if not _face_up_monster(state, context.player, "m-dark-magician"):
            return False
        if _is_protected(state, opponent, context.player):
            return False
        return any(
            card is not None for card in _cards(state, opponent, "monster_zone")
        )

    def thousand_knives(state: dict[str, Any], context: EffectContext) -> None:
        opponent = opponent_of(context.player)
        if _is_protected(state, opponent, context.player):
            _move_to_grave(state, context.source_instance_id)
            return
        candidates = [
            (idx, card)
            for idx, card in enumerate(_cards(state, opponent, "monster_zone"))
            if card is not None
        ]
        if not candidates:
            _move_to_grave(state, context.source_instance_id)
            return
        chosen = None
        if context.target_instance_ids:
            tid = context.target_instance_ids[0]
            chosen = next(
                ((idx, card) for idx, card in candidates if card["instance_id"] == tid),
                None,
            )
        if chosen is None and (
            len(candidates) == 1 or is_ai_controlled(state, context.player)
        ):
            chosen = max(
                candidates,
                key=lambda item: current_stats(state, item[1]["instance_id"])["atk"],
            )
        if chosen is not None:
            t_idx, t_card = chosen
            _record_thousand_knives_event(
                state,
                context.player,
                context.source_instance_id,
                opponent,
                t_idx,
                t_card,
            )
            destroy_card(state, t_card["instance_id"], by_player=context.player)
            _move_to_grave(state, context.source_instance_id)
            return
        state["pending_decision"] = {
            "type": "select_field_cards",
            "player": context.player,
            "source_instance_id": context.source_instance_id,
            "effect_card_id": "s-thousand-knives",
            "min_count": 1,
            "max_count": 1,
            "target_mode": "field-opponent-monster",
            "target_player": opponent,
            "eligible_target_instance_ids": [
                card["instance_id"] for _, card in candidates
            ],
        }

    registry.register(
        EffectDefinition(
            card_id="s-thousand-knives",
            effect_id="activate",
            effect_type="activated",
            speed=1,
            resolve=thousand_knives,
            can_activate=thousand_knives_condition,
            source_zones=frozenset({"hand", "spell_trap_zone"}),
            phases=MAIN_PHASES,
            requires_target=False,
            move_source_on_activation=True,
            discard_source_after_resolution=False,
        )
    )

    # s-soul-release — Giải Thoát Linh Hồn: chọn tối đa 5 lá trong Mộ 2 bên, loại bỏ và đổi LP theo chủ sở hữu từng lá.
    def _apply_soul_release_targets(
        state: dict[str, Any],
        player: str,
        source_instance_id: str | None,
        target_ids: list[str] | tuple[str, ...],
    ) -> None:
        own_count = 0
        opponent_count = 0
        for target_id in target_ids:
            target = find_card(state, target_id)
            if not target or target[1] != "graveyard":
                continue
            owner = target[0]
            move_card(state, target_id, owner, "banished")
            if owner == player:
                own_count += 1
            else:
                opponent_count += 1
        if own_count:
            change_life_points(state, player, own_count * 500)
        if opponent_count and not state.get("over"):
            change_life_points(
                state, opponent_of(player), -(opponent_count * 500)
            )
        if source_instance_id:
            _move_to_grave(state, source_instance_id)

    def soul_release_condition(
        state: dict[str, Any], context: EffectContext
    ) -> bool:
        all_grave_ids = {
            card["instance_id"]
            for side in ("player", "ai")
            for card in state["players"][side]["graveyard"]
            if card and card.get("instance_id")
        }
        if not all_grave_ids:
            return False
        if context.target_instance_ids:
            return (
                1 <= len(context.target_instance_ids) <= 5
                and len(set(context.target_instance_ids))
                == len(context.target_instance_ids)
                and all(tid in all_grave_ids for tid in context.target_instance_ids)
            )
        return True

    def soul_release(state: dict[str, Any], context: EffectContext) -> None:
        opponent = opponent_of(context.player)
        opp_grave_ids = [
            card["instance_id"]
            for card in state["players"][opponent]["graveyard"]
            if card and card.get("instance_id")
        ]
        own_grave_ids = [
            card["instance_id"]
            for card in state["players"][context.player]["graveyard"]
            if card and card.get("instance_id")
        ]
        all_grave_ids = opp_grave_ids + own_grave_ids
        if not all_grave_ids:
            _move_to_grave(state, context.source_instance_id)
            return
        if context.target_instance_ids:
            _apply_soul_release_targets(
                state,
                context.player,
                context.source_instance_id,
                context.target_instance_ids,
            )
            return
        if is_ai_controlled(state, context.player):
            chosen_ids = (opp_grave_ids + own_grave_ids)[:5]
            _apply_soul_release_targets(
                state,
                context.player,
                context.source_instance_id,
                chosen_ids,
            )
            return
        state["pending_decision"] = {
            "type": "select_graveyard_card",
            "player": context.player,
            "source_instance_id": context.source_instance_id,
            "effect_card_id": "s-soul-release",
            "min_count": 1,
            "max_count": min(5, len(all_grave_ids)),
            "target_mode": "grave-any",
            "eligible_target_instance_ids": all_grave_ids,
        }

    registry.register(
        EffectDefinition(
            card_id="s-soul-release",
            effect_id="activate",
            effect_type="activated",
            speed=1,
            resolve=soul_release,
            can_activate=soul_release_condition,
            source_zones=frozenset({"hand", "spell_trap_zone"}),
            phases=MAIN_PHASES,
            requires_target=False,
            move_source_on_activation=True,
            discard_source_after_resolution=False,
        )
    )

    # s-mystical-space-typhoon — Lốc Xoáy Không Gian Huyền Bí: phá hủy 1 Lá Phép/Bẫy trên sân (trừ bài miễn nhiễm).
    register(
        "s-mystical-space-typhoon",
        destroy_target,
        lambda state, target, _context: _target_in_zone(
            state, target, frozenset({"spell_trap_zone", "field_zone"})
        )
        and not is_own_nibelungs_ring(
            (find_card(state, target) or (None, None, None, None))[3],
            _context.player,
        )
        and not is_protected_from_harmful_effect(
            state, target, by_player=_context.player
        ),
    )

    # s-soul-taker — Thợ Săn Linh Hồn: phá hủy quái thú ngửa của đối thủ và cho chủ của nó 1000 LP.
    def soul_taker(state: dict[str, Any], context: EffectContext) -> None:
        target = _target(state, context)
        if target[1] != "monster_zone" or target[3].get("face_down", False):
            return
        owner, card = target[0], target[3]
        if _is_protected(state, owner, context.player):
            return
        destroyed = destroy_card(
            state, card["instance_id"], by_player=context.player
        )
        if destroyed and not state.get("over"):
            change_life_points(state, owner, 1000)

    register(
        "s-soul-taker",
        soul_taker,
        lambda state, target, context: _target_in_zone(
            state,
            target,
            frozenset({"monster_zone"}),
            owner=opponent_of(context.player),
            category="monster",
            face_up=True,
        )
        and not _is_protected(
            state, opponent_of(context.player), context.player
        ),
    )

    # s-shrink — Thu Nhỏ: giảm ATK gốc của quái thú được chọn còn một nửa.
    def shrink(state: dict[str, Any], context: EffectContext) -> None:
        target = _target(state, context)[3]
        updated = add_stat_modifier(
            state,
            target_instance_id=target["instance_id"],
            source_instance_id=context.source_instance_id,
            source_card_id=context.card_id,
            owner=context.player,
            stat="atk",
            operation="set",
            value=max(0, target["base_atk"] // 2),
            duration={"type": "permanent"},
        )
        _replace_state(state, updated)

    register(
        "s-shrink",
        shrink,
        lambda state, target, _context: _target_in_zone(
            state,
            target,
            frozenset({"monster_zone"}),
            category="monster",
            face_up=True,
        ),
    )

    # s-remove-trap — Giải Trừ Cạm Bẫy: phá hủy 1 Lá Bẫy ngửa trên sân.
    register(
        "s-remove-trap",
        destroy_target,
        lambda state, target, _context: (
            _target_in_zone(
                state,
                target,
                frozenset({"spell_trap_zone"}),
                category="trap",
                face_up=True,
            )
        ),
    )

    # s-de-spell — Giải Trừ Ma Pháp: phá hủy 1 Lá Phép ngửa trên sân.
    register(
        "s-de-spell",
        destroy_target,
        lambda state, target, _context: _target_in_zone(
            state,
            target,
            frozenset({"spell_trap_zone"}),
            category="spell",
            face_up=True,
        )
        and not is_own_nibelungs_ring(
            (find_card(state, target) or (None, None, None, None))[3],
            _context.player,
        ),
    )

    # t-compulsory-evacuation-device — Cưỡng Chế Tháo Trang Bị: trả 1 quái thú trên sân về tay người đang điều khiển và chuyển quyền sở hữu cho họ.
    def compulsory_evacuation_activate(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        target = _target(state, context)
        if target[1] == "monster_zone" and not is_equipped_with_nibelungs_ring(
            state, target[3].get("instance_id")
        ):
            _return_monster_to_controller_hand(state, target[0], target[3])
        _move_to_grave(state, context.source_instance_id)

    registry.register(
        _trap_definition(
            "t-compulsory-evacuation-device",
            compulsory_evacuation_activate,
            target_validator=lambda state, target, _context: _target_in_zone(
                state,
                target,
                frozenset({"monster_zone"}),
                category="monster",
            )
            and not _is_protected(
                state,
                find_card(state, target)[0],
                _context.player,
            ),
            requires_target=True,
            can_chain=False,
            can_activate=_opponent_attack_pending_can_activate,
        )
    )

def _opponent_attack_pending_can_activate(
    state: Mapping[str, Any], context: EffectContext
) -> bool:
    pending_battle = state.get("pending_battle")
    return bool(
        _can_activate_set_trap(state, context)
        and isinstance(pending_battle, Mapping)
        and pending_battle.get("attacker_player") == opponent_of(context.player)
        and isinstance(pending_battle.get("attacker_instance_id"), str)
    )


SOLID_DRAGON_DESTRUCTION_CARD_IDS = frozenset(
    {
        "s-raigeki",
        "s-dark-hole",
        "s-lightning-storm",
        "s-fissure",
        "s-smashing-ground",
        "s-tribute-to-the-doomed",
        "s-soul-taker",
        "s-thousand-knives",
        "s-burst-stream-of-destruction",
        "s-dark-burning-attack",
        "s-dark-burning-magic",
        "s-diffusion-wave-motion",
        "s-magical-dimension",
        "s-dicephoon",
        "s-soul-exchange",
        "s-brain-control",
        "s-change-of-heart",
        "t-mirror-force",
        "t-ring-of-destruction",
        "t-trap-hole",
        "t-sakuretsu-armor",
        "t-torrential-tribute",
        "t-compulsory-evacuation-device",
        "t-crush-card-virus",
        "t-ordeal-of-a-traveler",
        "m-man-eater-bug",
        "m-night-assailant",
        "m-blue-eyes-alternative-white-dragon",
        "m-obelisk-the-tormentor",
        "m-the-winged-dragon-of-ra",
        "m-chaos-dragon-levianeer",
        "m-ryko-lightsworn-hunter",
        "m-black-luster-soldier-envoy-of-the-beginning",
        "m-gandora-the-dragon-of-destruction",
        "m-chaos-emperor-dragon-envoy-of-the-end",
        "m-time-wizard",
    }
)


def complete_post_chain_solid_dragon_summon(
    state: dict[str, Any], payload: Mapping[str, Any]
) -> None:
    """Triệu hồi Đặc biệt Rồng Trắng Mắt Xanh sau khi bài phá hủy đối thủ đã giải quyết và vào Mộ."""
    player = payload.get("player")
    if player not in {"player", "ai"} or state.get("over"):
        return
    target = next(
        (
            card
            for card in _cards(state, player, "deck")
            if card.get("card_id") == "m-blue-eyes-white-dragon"
            and _can_be_special_summoned(card)
        ),
        None,
    )
    if target and _special_summon(state, player, target["instance_id"]):
        summoned = find_card(state, target["instance_id"])
        if summoned and summoned[1] == "monster_zone":
            summoned[3]["allow_position_change_on_summon_turn"] = True


def queue_post_chain_solid_dragon_prompt(
    state: dict[str, Any], resolved_links: list[Mapping[str, Any]]
) -> None:
    """Sau khi bài/hiệu ứng KHÔNG phải phá hủy của đối thủ giải quyết xong & vào Mộ, mở hộp thoại hỏi Rồng Trắng Mắt Xanh Thể Rắn."""
    if state.get("over") or not resolved_links:
        return
    if state.get("pending_decision"):
        # Lá bài 2 giai đoạn (Món Quà Của Thiên Thần, Xúc Xắc Triệu Hồi...) đang chờ bước chọn bài -> hoãn hỏi Thể Rắn đến khi hoàn tất & vào Mộ
        non_destruction_links = [
            {"player": link.get("player"), "card_id": link.get("card_id")}
            for link in resolved_links
            if link.get("card_id") not in SOLID_DRAGON_DESTRUCTION_CARD_IDS
        ]
        if non_destruction_links:
            deferred = state.setdefault("_deferred_solid_dragon_quick_links", [])
            deferred.extend(non_destruction_links)
        return
    for side in ("player", "ai"):
        opponent = opponent_of(side)
        had_non_destruction_opp_link = any(
            link.get("player") == opponent
            and link.get("card_id") not in SOLID_DRAGON_DESTRUCTION_CARD_IDS
            for link in resolved_links
        )
        if not had_non_destruction_opp_link:
            continue
        usage_key = f"{side}:m-blue-eyes-solid-dragon:quick"
        if state.get("effect_uses", {}).get(usage_key) == state["turn"]:
            continue
        solid = next(
            (
                card
                for card in _cards(state, side, "monster_zone")
                if card
                and card.get("card_id") == "m-blue-eyes-solid-dragon"
                and not card.get("face_down", False)
                and not monster_effects_are_negated(state, card["instance_id"])
            ),
            None,
        )
        if not solid:
            continue
        has_blue_eyes_in_deck = any(
            card.get("card_id") == "m-blue-eyes-white-dragon"
            and _can_be_special_summoned(card)
            for card in _cards(state, side, "deck")
        )
        if not has_blue_eyes_in_deck:
            continue
        if is_ai_controlled(state, side):
            state.setdefault("effect_uses", {})[usage_key] = state["turn"]
            owner = solid["owner"]
            found_solid = find_card(state, solid["instance_id"])
            source_zone_index = found_solid[2] if found_solid else 0
            card_snapshot = deepcopy(solid)
            move_card(state, solid["instance_id"], owner, "deck")
            random.shuffle(_cards(state, owner, "deck"))
            ret_seq = int(state.get("solid_dragon_return_seq") or 0) + 1
            state["solid_dragon_return_seq"] = ret_seq
            ret_events = state.setdefault("last_solid_dragon_return_events", [])
            ret_events.append(
                {
                    "seq": ret_seq,
                    "player": side,
                    "source_instance_id": solid["instance_id"],
                    "source_zone_index": source_zone_index,
                    "after_destruction": False,
                    "card": card_snapshot,
                }
            )
            if len(ret_events) > 10:
                del ret_events[:-10]
            complete_post_chain_solid_dragon_summon(state, {"player": side})
            continue
        state["pending_decision"] = {
            "type": "solid_dragon_quick_prompt",
            "player": side,
            "source_instance_id": solid["instance_id"],
            "effect_card_id": "m-blue-eyes-solid-dragon",
        }
        return


def complete_solid_dragon_quick_prompt(
    state: dict[str, Any], player: str, *, accept: bool
) -> None:
    """Xử lý lựa chọn Hủy / Xác nhận cho Hiệu ứng Nhanh của Rồng Trắng Mắt Xanh Thể Rắn sau khi bài đối thủ giải quyết."""
    pending = state.get("pending_decision")
    if (
        not isinstance(pending, Mapping)
        or pending.get("type") != "solid_dragon_quick_prompt"
        or pending.get("player") != player
    ):
        raise DuelRuleError("Không có hộp thoại Rồng Trắng Mắt Xanh Thể Rắn đang chờ.")
    source_id = pending.get("source_instance_id")
    state["pending_decision"] = None
    if not accept:
        return
    source = find_card(state, source_id)
    if (
        not source
        or source[0] != player
        or source[1] != "monster_zone"
        or source[3].get("face_down", False)
        or source[3].get("card_id") != "m-blue-eyes-solid-dragon"
        or monster_effects_are_negated(state, source_id)
    ):
        raise DuelRuleError("Rồng Trắng Mắt Xanh Thể Rắn không còn ngửa mặt trên sân.")
    usage_key = f"{player}:m-blue-eyes-solid-dragon:quick"
    if state.get("effect_uses", {}).get(usage_key) == state["turn"]:
        raise DuelRuleError("Hiệu ứng này chỉ được sử dụng 1 lần mỗi lượt.")
    state.setdefault("effect_uses", {})[usage_key] = state["turn"]
    owner = source[3]["owner"]
    source_zone_index = source[2]
    card_snapshot = deepcopy(source[3])
    move_card(state, source_id, owner, "deck")
    random.shuffle(_cards(state, owner, "deck"))
    ret_seq = int(state.get("solid_dragon_return_seq") or 0) + 1
    state["solid_dragon_return_seq"] = ret_seq
    ret_events = state.setdefault("last_solid_dragon_return_events", [])
    ret_events.append(
        {
            "seq": ret_seq,
            "player": player,
            "source_instance_id": source_id,
            "source_zone_index": source_zone_index,
            "after_destruction": False,
            "card": card_snapshot,
        }
    )
    if len(ret_events) > 10:
        del ret_events[:-10]
    complete_post_chain_solid_dragon_summon(state, {"player": player})


def complete_kings_knight_prompt(
    state: dict[str, Any], player: str, *, accept: bool
) -> None:
    """Xử lý lựa chọn Hủy / Xác nhận cho hiệu ứng Triệu hồi Kỵ Sĩ Jack của Nhà Vua Hiệp Sĩ."""
    pending = state.get("pending_decision")
    if (
        not isinstance(pending, Mapping)
        or pending.get("type") != "kings_knight_prompt"
        or pending.get("player") != player
    ):
        raise DuelRuleError("Không có hộp thoại Nhà Vua Hiệp Sĩ đang chờ.")
    source_id = pending.get("source_instance_id")
    state["pending_decision"] = None
    if not accept:
        return
    if _empty_monster_zone(state, player) is None:
        return
    if not _face_up_monster(state, player, "m-queens-knight"):
        return
    if source_id and monster_effects_are_negated(state, source_id):
        return
    target = next(
        (
            ("deck", deck_card)
            for deck_card in reversed(_cards(state, player, "deck"))
            if deck_card.get("card_id") == "m-jacks-knight"
            and _can_be_special_summoned(deck_card)
        ),
        None,
    )
    if target is None:
        target = next(
            (
                ("hand", hand_card)
                for hand_card in _cards(state, player, "hand")
                if hand_card.get("card_id") == "m-jacks-knight"
                and _can_be_special_summoned(hand_card)
            ),
            None,
        )
    if target is None:
        return
    source_zone, jack_card = target
    if _special_summon(state, player, jack_card["instance_id"]):
        if source_zone == "deck":
            random.shuffle(_cards(state, player, "deck"))
        summoned = find_card(state, jack_card["instance_id"])
        if summoned and summoned[1] == "monster_zone":
            summoned[3]["allow_position_change_on_summon_turn"] = True


def complete_berfomet_prompt(
    state: dict[str, Any], player: str, *, accept: bool
) -> None:
    """Xử lý lựa chọn Hủy / Xác nhận cho hiệu ứng thêm Vua Sư Tử 1 Sừng của Berfomet."""
    pending = state.get("pending_decision")
    if (
        not isinstance(pending, Mapping)
        or pending.get("type") != "berfomet_prompt"
        or pending.get("player") != player
    ):
        raise DuelRuleError("Không có hộp thoại Berfomet đang chờ.")
    source_id = pending.get("source_instance_id")
    state["pending_decision"] = None
    if not accept:
        return
    if source_id and monster_effects_are_negated(state, source_id):
        return
    target = next(
        (
            deck_card
            for deck_card in reversed(_cards(state, player, "deck"))
            if deck_card.get("card_id") == "m-gazelle-king-of-mythical-beasts"
        ),
        None,
    )
    if target is None:
        return
    move_card(state, target["instance_id"], player, "hand")
    random.shuffle(_cards(state, player, "deck"))


def _register_normal_traps(registry: EffectRegistry) -> None:
    def trap_hole_target_is_valid(
        state: Mapping[str, Any],
        target_id: str,
        context: EffectContext,
    ) -> bool:
        target = find_card(state, target_id)
        return bool(
            target
            and target[0] == opponent_of(context.player)
            and target[1] == "monster_zone"
        )

    def trap_hole_summon_is_valid(
        state: Mapping[str, Any],
        target_id: str,
    ) -> bool:
        target = find_card(state, target_id)
        return bool(
            target
            and (
                (
                    target[3].get("summoned_turn") == state["turn"]
                    and target[3].get("summon_method")
                    in {"normal", "tribute", "special"}
                )
                or target[3].get("flip_summoned_turn") == state["turn"]
                or target[3].get("set_turn") == state["turn"]
            )
        )

    def trap_hole_can_activate(
        state: Mapping[str, Any],
        context: EffectContext,
    ) -> bool:
        return (
            _can_activate_set_trap(state, context)
            and state.get("chain", {}).get("status") == "closed"
            and bool(context.target_instance_ids)
            and trap_hole_target_is_valid(
                state,
                context.target_instance_ids[0],
                context,
            )
            and trap_hole_summon_is_valid(
                state,
                context.target_instance_ids[0],
            )
        )

    def trap_hole(
        state: dict[str, Any],
        context: EffectContext,
    ) -> None:
        target_id = (
            context.target_instance_ids[0]
            if context.target_instance_ids
            else context.payload.get("summon_instance_id")
        )
        if trap_hole_target_is_valid(state, target_id, context):
            target_found = find_card(state, target_id)
            if (
                target_found
                and target_found[3].get("card_id") == KURIBOH_ID
                and target_found[3].get("summoned_turn") == state.get("turn")
            ):
                shield_events = state.get("last_kuriboh_life_shield_events")
                if isinstance(shield_events, list) and any(
                    ev.get("kuriboh_instance_id") == target_id for ev in shield_events
                ):
                    state["last_kuriboh_life_shield_events"] = [
                        ev for ev in shield_events if ev.get("kuriboh_instance_id") != target_id
                    ]
                    target_owner = target_found[0]
                    shields = state.get("kuriboh_life_shield")
                    if isinstance(shields, dict) and int(shields.get(target_owner, 0) or 0) > 0:
                        shields[target_owner] = int(shields[target_owner]) - 1
            destroy_card(state, target_id, by_player=context.player)
        _move_to_grave(state, context.source_instance_id)

    registry.register(
        _trap_definition(
            "t-trap-hole",
            trap_hole,
            target_validator=trap_hole_target_is_valid,
            requires_target=True,
            can_activate=trap_hole_can_activate,
        )
    )

    def grave_robber_target_is_valid(
        state: Mapping[str, Any],
        target_id: str,
        context: EffectContext,
    ) -> bool:
        target = find_card(state, target_id)
        return bool(
            target
            and target[0] == opponent_of(context.player)
            and target[1] == "graveyard"
        )

    def grave_robber_can_activate(
        state: Mapping[str, Any],
        context: EffectContext,
    ) -> bool:
        found = find_card(state, context.source_instance_id)
        if not found:
            return False
        owner, zone, _, _ = found
        if owner != context.player:
            return False
        if not any(_cards(state, opponent_of(context.player), "graveyard")):
            return False
        if zone == "hand":
            return (
                state.get("turn_player") == context.player
                and state.get("phase") in {"main1", "main2"}
                and any(
                    slot is None
                    for slot in state["players"][context.player]["spell_trap_zone"]
                )
            )
        if zone == "spell_trap_zone":
            return _can_activate_set_trap(state, context)
        return False

    def grave_robber(state: dict[str, Any], context: EffectContext) -> None:
        source = find_card(state, context.source_instance_id)
        if source and source[1] == "spell_trap_zone":
            source[3]["face_down"] = False
        opp_grave = _cards(state, opponent_of(context.player), "graveyard")
        if not opp_grave:
            _move_to_grave(state, context.source_instance_id)
            return
        if context.target_instance_ids:
            target_id = context.target_instance_ids[0]
            if not grave_robber_target_is_valid(state, target_id, context):
                return
            move_card(state, target_id, context.player, "hand")
            _move_to_grave(state, context.source_instance_id)
            return
        if is_ai_controlled(state, context.player):
            chosen = opp_grave[-1]
            move_card(state, chosen["instance_id"], context.player, "hand")
            _move_to_grave(state, context.source_instance_id)
            return
        state["pending_decision"] = {
            "type": "select_graveyard_card",
            "player": context.player,
            "count": 1,
            "target_mode": "grave-opponent-any",
            "source_instance_id": context.source_instance_id,
            "effect_card_id": "t-graverobber",
            "eligible_target_instance_ids": [
                card["instance_id"] for card in opp_grave
            ],
            "eligible_cards": [deepcopy(card) for card in opp_grave],
        }

    # Kẻ Trộm Mộ: thả lên sân phát sáng, mở popup chọn 1 lá trong Mộ đối thủ để lấy về tay.
    registry.register(
        EffectDefinition(
            card_id="t-graverobber",
            effect_id="activate",
            effect_type="activated",
            speed=2,
            resolve=grave_robber,
            can_activate=grave_robber_can_activate,
            source_zones=frozenset({"hand", "spell_trap_zone"}),
            phases=frozenset({"draw", "standby", "main1", "battle", "main2", "end"}),
            can_chain=True,
            move_source_on_activation=True,
            destination_zone="spell_trap_zone",
        )
    )

    def heavy_storm_duster_target_is_valid(
        state: Mapping[str, Any],
        target_id: str,
        _context: EffectContext,
    ) -> bool:
        if target_id == _context.source_instance_id:
            return False
        target = find_card(state, target_id)
        return bool(
            target
            and target[1] in {"spell_trap_zone", "field_zone"}
            and target[3].get("category") in {"spell", "trap"}
            and not is_own_nibelungs_ring(target[3], _context.player)
        )

    def heavy_storm_duster_can_activate(
        state: Mapping[str, Any],
        context: EffectContext,
    ) -> bool:
        source = find_card(state, context.source_instance_id)
        if not source or source[0] != context.player or source[1] != "spell_trap_zone":
            return False
        is_face_down = bool(source[3].get("face_down", False))
        chain = state.get("chain", {})
        links = chain.get("links", [])
        if chain.get("status") != "open" or not links:
            return False
        usable_zone_state = (
            source[3].get("set_turn", 0) < state["turn"]
            and (is_face_down or chain.get("status") == "open")
        )
        prev_link = links[-1]
        is_opponent_spell_trap = (
            prev_link.get("player") == opponent_of(context.player)
            and str(prev_link.get("card_id", "")).startswith(("s-", "t-"))
        )
        return bool(
            usable_zone_state
            and is_opponent_spell_trap
            and 1 <= len(context.target_instance_ids) <= 2
        )

    def heavy_storm_duster(state: dict[str, Any], context: EffectContext) -> None:
        # Cơn Bão Lớn: phá hủy 1-2 Lá Phép/Bẫy đã chọn trên sân; nếu trúng lá đối thủ vừa kích hoạt thì vô hiệu hóa và phá hủy nó.
        links = state.get("chain", {}).get("links", [])
        source_index = next(
            (
                idx
                for idx, link in enumerate(links)
                if link.get("source_instance_id") == context.source_instance_id
            ),
            None,
        )
        prev_link = (
            links[source_index - 1]
            if source_index is not None and source_index > 0
            else None
        )
        for target_id in context.target_instance_ids:
            if (
                prev_link is not None
                and prev_link.get("player") == opponent_of(context.player)
                and prev_link.get("source_instance_id") == target_id
            ):
                prev_link["negated"] = True
            if find_card(state, target_id):
                destroy_card(state, target_id, by_player=context.player)
        _move_to_grave(state, context.source_instance_id)

    # Cơn Bão Lớn chỉ chọn tối đa hai Lá Phép/Bẫy đang nằm trên sân.
    registry.register(
        _trap_definition(
            "t-heavy-storm-duster",
            heavy_storm_duster,
            target_validator=heavy_storm_duster_target_is_valid,
            requires_target=True,
            can_activate=heavy_storm_duster_can_activate,
        )
    )

    # t-robbin-goblin — Tên Trộm Yêu Tinh: kích hoạt trực tiếp lên vùng phép/bẫy; mỗi khi gây sát thương cho đối thủ, đối thủ bỏ ngẫu nhiên 1 lá trên tay.
    def _can_activate_robbin_goblin(state: Mapping[str, Any], context: EffectContext) -> bool:
        found = find_card(state, context.source_instance_id)
        if not found:
            return False
        owner, zone, _, _ = found
        if owner != context.player:
            return False
        if zone == "hand":
            return (
                state.get("turn_player") == context.player
                and state.get("phase") in {"main1", "main2"}
                and any(
                    slot is None
                    for slot in state["players"][context.player]["spell_trap_zone"]
                )
            )
        if zone == "spell_trap_zone":
            return _can_activate_set_trap(state, context)
        return False

    def _resolve_robbin_goblin_activate(state: dict[str, Any], context: EffectContext) -> None:
        source = find_card(state, context.source_instance_id)
        if source and source[1] == "spell_trap_zone":
            source[3]["face_down"] = False

    registry.register(
        EffectDefinition(
            card_id="t-robbin-goblin",
            effect_id="activate",
            effect_type="activated",
            speed=2,
            resolve=_resolve_robbin_goblin_activate,
            can_activate=_can_activate_robbin_goblin,
            source_zones=frozenset({"hand", "spell_trap_zone"}),
            phases=frozenset({"draw", "standby", "main1", "battle", "main2", "end"}),
            can_chain=True,
            move_source_on_activation=True,
            destination_zone="spell_trap_zone",
        )
    )

    # t-gravity-bind — Mạng Lưới Trọng Lực: hiệu ứng liên tục ngăn quái thú Cấp 4 trở lên tấn công.
    def gravity_bind_activate(state: dict[str, Any], context: EffectContext) -> None:
        pending_battle = state.get("pending_battle")
        if not isinstance(pending_battle, Mapping):
            return
        attacker_player = pending_battle.get("attacker_player")
        attacker_id = pending_battle.get("attacker_instance_id")
        found = find_card(state, attacker_id) if isinstance(attacker_id, str) else None
        if (
            found
            and attacker_player in {"player", "ai"}
            and found[0] == attacker_player
            and found[1] == "monster_zone"
            and _level(found[3]) >= 4
            and not _is_protected(state, attacker_player, context.player)
        ):
            state.setdefault("battle", {})["attack_cancelled"] = True

    registry.register(
        _trap_definition(
            "t-gravity-bind",
            gravity_bind_activate,
            can_chain=False,
        )
    )

    # t-solemn-wishes — Ân Huệ Của Thần: hồi 500 LP mỗi khi chủ bài rút bài.
    registry.register(
        _trap_definition(
            "t-solemn-wishes",
            lambda _state, _context: None,
        )
    )

    # t-dragon-capture-jar — Hũ Nhốt Rồng: cho phép kích hoạt trực tiếp từ tay như Bài Phép (Main 1/2) hoặc úp trên sân;
    # khi úp trên sân sẽ chỉ tự động kích hoạt khi quái thú Rồng của đối thủ tuyên bố tấn công.
    def _can_activate_dragon_capture_jar(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        found = find_card(state, context.source_instance_id)
        if not found:
            return False
        owner, zone, _, _ = found
        if owner != context.player or trap_effect_is_negated(state, context.player):
            return False
        if zone == "hand":
            return (
                state.get("turn_player") == context.player
                and state.get("phase") in {"main1", "main2"}
                and any(
                    slot is None
                    for slot in state["players"][context.player]["spell_trap_zone"]
                )
            )
        if zone == "spell_trap_zone":
            return _can_activate_set_trap(state, context)
        return False

    def dragon_capture_jar(state: dict[str, Any], context: EffectContext) -> None:
        source = find_card(state, context.source_instance_id)
        if source and source[1] == "spell_trap_zone":
            source[3]["face_down"] = False
        opponent = opponent_of(context.player)
        if not _is_protected(state, opponent, context.player):
            for monster in _cards(state, opponent, "monster_zone"):
                if (
                    monster
                    and not monster.get("face_down", False)
                    and _is_dragon(monster)
                ):
                    monster["position"] = "defense"

    registry.register(
        EffectDefinition(
            card_id="t-dragon-capture-jar",
            effect_id="activate",
            effect_type="activated",
            speed=1,
            resolve=dragon_capture_jar,
            can_activate=_can_activate_dragon_capture_jar,
            source_zones=frozenset({"hand", "spell_trap_zone"}),
            phases=frozenset({"draw", "standby", "main1", "battle", "main2", "end"}),
            can_chain=False,
            move_source_on_activation=True,
            destination_zone="spell_trap_zone",
        )
    )

    def bind_monster(state: dict[str, Any], context: EffectContext) -> None:
        target_id = context.target_instance_ids[0]
        if is_equipped_with_nibelungs_ring(state, target_id):
            return
        source = find_card(state, context.source_instance_id)
        if not source or source[1] != "spell_trap_zone":
            return
        source[3]["target_instance_id"] = target_id
        pending_battle = state.get("pending_battle")
        if (
            isinstance(pending_battle, Mapping)
            and pending_battle.get("attacker_instance_id") == target_id
        ):
            state.setdefault("battle", {})["attack_cancelled"] = True

    # t-spellbinding-circle — Vòng Tròn Pháp Thuật: khóa tấn công/đổi thế; tự hủy khi mục tiêu rời sân.
    registry.register(
        _trap_definition(
            "t-spellbinding-circle",
            bind_monster,
            target_validator=lambda state, target, context: _target_in_zone(
                state,
                target,
                frozenset({"monster_zone"}),
                owner=opponent_of(context.player),
                category="monster",
                face_up=True,
            ),
            requires_target=True,
        )
    )

    def shadow_spell(state: dict[str, Any], context: EffectContext) -> None:
        bind_monster(state, context)
        target_id = context.target_instance_ids[0]
        updated = add_stat_modifier(
            state,
            target_instance_id=target_id,
            source_instance_id=context.source_instance_id,
            source_card_id=context.card_id,
            owner=context.player,
            stat="atk",
            operation="decrease",
            value=700,
            duration={"type": "source_or_target_leaves_field"},
        )
        _replace_state(state, updated)

    # t-shadow-spell — Lời Nguyền Bóng Tối: giảm 700 ATK, khóa tấn công/đổi thế đến khi mục tiêu rời sân.
    registry.register(
        _trap_definition(
            "t-shadow-spell",
            shadow_spell,
            target_validator=lambda state, target, context: _target_in_zone(
                state,
                target,
                frozenset({"monster_zone"}),
                owner=opponent_of(context.player),
                category="monster",
                face_up=True,
            ),
            requires_target=True,
        )
    )

    # Bánh Xe Ác Mộng: khóa quái thú đối thủ, gây 500 sát thương mỗi Standby Phase.
    def nightmare_wheel(state: dict[str, Any], context: EffectContext) -> None:
        target_id = context.target_instance_ids[0]
        if is_equipped_with_nibelungs_ring(state, target_id):
            return
        source = find_card(state, context.source_instance_id)
        if source and source[1] == "spell_trap_zone":
            source[3]["target_instance_id"] = target_id
            pending_battle = state.get("pending_battle")
            if (
                isinstance(pending_battle, Mapping)
                and pending_battle.get("attacker_instance_id") == target_id
            ):
                state.setdefault("battle", {})["attack_cancelled"] = True

    registry.register(
        _trap_definition(
            "t-nightmare-wheel",
            nightmare_wheel,
            target_validator=lambda state, target, context: _target_in_zone(
                state,
                target,
                frozenset({"monster_zone"}),
                owner=opponent_of(context.player),
                category="monster",
                face_up=True,
            ),
            requires_target=True,
        )
    )

    # Tiếng Gọi Của Cái Chết Và Sự Sống: hồi sinh quái thú trong Mộ và gắn nó với lá Bẫy.
    def call_of_the_haunted(state: dict[str, Any], context: EffectContext) -> None:
        target_id = context.target_instance_ids[0]
        if _special_summon(state, context.player, target_id):
            source = find_card(state, context.source_instance_id)
            if source and source[1] == "spell_trap_zone":
                source[3]["target_instance_id"] = target_id

    def call_of_the_haunted_condition(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        return (
            _can_activate_set_trap(state, context)
            and _empty_monster_zone(state, context.player) is not None
        )

    registry.register(
        _trap_definition(
            "t-call-of-the-haunted",
            call_of_the_haunted,
            target_validator=lambda state, target, _context: (
                _special_summon_target_in_zone(
                    state,
                    target,
                    frozenset({"graveyard"}),
                )
                and _empty_monster_zone(state, _context.player) is not None
            ),
            requires_target=True,
            can_activate=call_of_the_haunted_condition,
        )
    )


def _register_counter_traps(registry: EffectRegistry) -> None:
    def previous_link(
        state: Mapping[str, Any], context: EffectContext
    ) -> Mapping[str, Any] | None:
        chain = state.get("chain", {})
        links = chain.get("links", [])
        if (
            chain.get("status") != "open"
            or not links
            or links[-1].get("player") == context.player
        ):
            return None
        return links[-1]

    def negate_previous_link(
        state: dict[str, Any],
        context: EffectContext,
        *,
        expected_category: str | tuple[str, ...],
        lp_cost: int = 0,
        opponent_draws: bool = False,
        stay_on_field: bool = False,
    ) -> None:
        source = find_card(state, context.source_instance_id)
        if source and source[1] == "spell_trap_zone":
            source[3]["face_down"] = False

        links = state.get("chain", {}).get("links", [])
        source_index = next(
            (
                index
                for index, link in enumerate(links)
                if link.get("source_instance_id") == context.source_instance_id
            ),
            None,
        )
        if source_index is None or source_index == 0:
            return
        link = links[source_index - 1]
        if (
            link.get("player") == context.player
            or not str(link.get("card_id", "")).startswith(expected_category)
        ):
            return
        if lp_cost:
            if state["players"][context.player]["lp"] < lp_cost:
                return
            change_life_points(state, context.player, -lp_cost, is_cost=True)

        link["negated"] = True
        negated_source = find_card(state, link.get("source_instance_id"))
        if negated_source and negated_source[1] == "spell_trap_zone":
            destroy_card(
                state,
                negated_source[3]["instance_id"],
                by_player=context.player,
            )
        if opponent_draws and not state.get("over"):
            _draw(state, opponent_of(context.player), 1)

        if not stay_on_field:
            source = find_card(state, context.source_instance_id)
            if source and source[1] == "spell_trap_zone":
                move_card(state, context.source_instance_id, context.player, "graveyard")

    def register(
        card_id: str,
        *,
        expected_category: str | tuple[str, ...],
        lp_cost: int = 0,
        opponent_draws: bool = False,
        stay_on_field: bool = False,
        allow_face_up: bool = False,
        cost_on_resolve: bool = False,
        auto_chain: bool = False,
    ) -> None:
        def can_activate(
            state: Mapping[str, Any], context: EffectContext
        ) -> bool:
            target_link = previous_link(state, context)
            source = find_card(state, context.source_instance_id)
            if not source or source[1] != "spell_trap_zone":
                return False
            is_face_down = bool(source[3].get("face_down", False))
            usable_zone_state = (
                is_face_down and source[3].get("set_turn", 0) < state["turn"]
            ) or (allow_face_up and not is_face_down)
            return bool(
                usable_zone_state
                and target_link
                and (
                    not lp_cost
                    or state["players"][context.player]["lp"] >= lp_cost
                )
                and str(target_link.get("card_id", "")).startswith(expected_category)
            )

        def resolve(state: dict[str, Any], context: EffectContext) -> None:
            negate_previous_link(
                state,
                context,
                expected_category=expected_category,
                lp_cost=lp_cost if cost_on_resolve else 0,
                opponent_draws=opponent_draws,
                stay_on_field=stay_on_field,
            )

        def pay_cost(state: dict[str, Any], context: EffectContext) -> None:
            if lp_cost and not cost_on_resolve:
                change_life_points(state, context.player, -lp_cost, is_cost=True)

        registry.register(
            EffectDefinition(
                card_id=card_id,
                effect_id="activate",
                effect_type="activated",
                speed=3,
                resolve=resolve,
                can_activate=can_activate,
                on_activate=pay_cost if (lp_cost and not cost_on_resolve) else None,
                source_zones=frozenset({"spell_trap_zone"}),
                phases=frozenset(
                    {"draw", "standby", "main1", "battle", "main2", "end"}
                ),
                can_chain=True,
                auto_chain=auto_chain,
            )
        )

    # Bảy Món Đồ Của Tên Trộm: Bẫy Liên Tục; nằm lại ngửa trên sân, trả 500 LP khi giải quyết để vô hiệu & phá hủy Bẫy đối thủ.
    register(
        "t-seven-tools-of-the-bandit",
        expected_category="t-",
        lp_cost=500,
        stay_on_field=True,
        allow_face_up=True,
        cost_on_resolve=True,
        auto_chain=False,
    )

    # Chặn Bẫy: vô hiệu hóa và phá hủy một Lá Bẫy vừa được kích hoạt.
    register("t-trap-jammer", expected_category="t-")

    # Mua Chuộc: vô hiệu hóa và phá hủy Lá Phép/Bẫy; đối thủ rút 1 lá.
    register(
        "t-dark-bribe",
        expected_category=("s-", "t-"),
        opponent_draws=True,
    )

    # Pháp Trận Quấy Nhiễu: hủy kích hoạt Lá Phép.
    register("t-magic-jammer", expected_category="s-")


def _register_attack_traps(
    registry: EffectRegistry,
    rng: Callable[[], float],
) -> None:
    def attacker(state: Mapping[str, Any], context: EffectContext) -> tuple[str, dict[str, Any]] | None:
        attacker_id = (
            context.payload.get("attacker_instance_id")
            or (state.get("pending_battle") or {}).get("attacker_instance_id")
        )
        found = find_card(state, attacker_id) if isinstance(attacker_id, str) else None
        if (
            not found
            or found[1] != "monster_zone"
            or found[0] == context.player
            or found[3].get("face_down", False)
            or found[3].get("position") == "defense"
        ):
            return None
        return found[0], found[3]

    def battle_condition(state: Mapping[str, Any], context: EffectContext) -> bool:
        return _can_activate_set_trap(state, context) and attacker(state, context) is not None

    def ordeal_condition(state: Mapping[str, Any], context: EffectContext) -> bool:
        source = find_card(state, context.source_instance_id)
        return bool(
            attacker(state, context)
            and source
            and source[1] == "spell_trap_zone"
            and source[3].get("category") == "trap"
            and (
                _can_activate_set_trap(state, context)
                or not source[3].get("face_down", False)
            )
            and _cards(state, context.player, "hand")
        )

    def ordeal_of_a_traveler(state: dict[str, Any], context: EffectContext) -> None:
        attacker_data = attacker(state, context)
        hand = _cards(state, context.player, "hand")
        if not attacker_data or not hand:
            return

        selected_card = hand[min(int(rng() * len(hand)), len(hand) - 1)]
        selected_category = selected_card.get("category")
        selected_type = (
            "monster"
            if selected_category in {"monster", "fusion"}
            else selected_category
        )
        attacker_player, attacking_monster = attacker_data
        state.setdefault("battle", {})

        if not is_ai_controlled(state, attacker_player):
            state["_ordeal_traveler_pending"] = {
                "selected_type": selected_type,
                "attacker_instance_id": attacking_monster["instance_id"],
            }
            state["pending_decision"] = {
                "type": "ordeal_traveler_guess",
                "player": attacker_player,
                "source_instance_id": context.source_instance_id,
            }
            return

        guess_types = ("monster", "spell", "trap")
        guessed_type = guess_types[
            min(int(rng() * len(guess_types)), len(guess_types) - 1)
        ]
        if guessed_type != selected_type:
            move_card(
                state,
                attacking_monster["instance_id"],
                attacking_monster.get("owner", attacker_player),
                "hand",
            )
            state["battle"]["attack_cancelled"] = True

    def register(
        card_id: str,
        action: EffectAction,
        *,
        keep: bool = False,
        condition: Callable[[Mapping[str, Any], EffectContext], bool] | None = None,
    ) -> None:
        def resolve(state: dict[str, Any], context: EffectContext) -> None:
            source = find_card(state, context.source_instance_id)
            if source:
                source[3]["face_down"] = False
            action(state, context)
            source = find_card(state, context.source_instance_id)
            if source and not keep:
                _move_to_grave(state, context.source_instance_id)

        registry.register(
            EffectDefinition(
                card_id=card_id,
                effect_id="attack",
                effect_type="trigger",
                speed=2,
                resolve=resolve,
                can_activate=condition or battle_condition,
                source_zones=frozenset({"spell_trap_zone"}),
                phases=frozenset({"battle"}),
                can_chain=True,
            )
        )

    # Vòng Tròn Của Phù Thuật — khi quái thú Phù thủy tấn công, triệu hồi quái thú Phù thủy ≤2000 ATK.
    def magicians_circle(state: dict[str, Any], context: EffectContext) -> None:
        target = attacker(state, context)
        if not target:
            return
        attacking_player, attacking_monster = target
        if not _is_spellcaster(attacking_monster):
            return
        for owner in ("player", "ai"):
            candidates = [
                card
                for card in _cards(state, owner, "deck")
                if card.get("category") == "monster"
                and _is_spellcaster(card)
                and int(card.get("atk", card.get("base_atk", 0)) or 0) <= 2000
            ]
            slot = _empty_monster_zone(state, owner)
            if candidates and slot is not None:
                summoned = move_card(
                    state,
                    candidates[0]["instance_id"],
                    owner,
                    "monster_zone",
                    destination_index=slot,
                )
                summoned["face_down"] = False
                summoned["position"] = "attack"
                summoned["summon_method"] = "special"
                summoned["summoned_turn"] = state["turn"]
                resolve_monster_summon_effects(
                    state, owner, summoned["instance_id"], "special"
                )

    register("t-magicians-circle", magicians_circle)

    # t-mirror-force — Gương Phản Chiếu: phá hủy quái thú Tấn Công ngửa của đối thủ và hủy đòn tấn công.
    def mirror_force(state: dict[str, Any], context: EffectContext) -> None:
        attacking_player = context.payload.get("attacker_player")
        if attacking_player not in {"player", "ai"}:
            return
        if state.get("effect_protection", {}).get(attacking_player) == state["turn"]:
            return
        for monster in list(_cards(state, attacking_player, "monster_zone")):
            if monster and not monster.get("face_down", False) and monster.get("position") != "defense":
                destroy_card(
                    state, monster["instance_id"], by_player=context.player
                )
        state.setdefault("battle", {})["attack_cancelled"] = True

    register("t-mirror-force", mirror_force)

    # t-magic-cylinder — Trụ Ma Thuật: hủy đòn tấn công và gây sát thương bằng ATK của quái thú tấn công.
    def magic_cylinder(state: dict[str, Any], context: EffectContext) -> None:
        target = attacker(state, context)
        if not target:
            return
        player, monster = target
        shield_count = int(
            state.get("kuriboh_life_shield", {}).get(player, 0) or 0
        )
        if shield_count > 0:
            remaining = shield_count - 1
            state.setdefault("kuriboh_life_shield", {})[player] = remaining
            seq = int(state.get("life_shield_break_seq") or 0) + 1
            state["life_shield_break_seq"] = seq
            breaks = state.setdefault("last_life_shield_break_events", [])
            breaks.append(
                {
                    "seq": seq,
                    "player": player,
                    "attacker_player": player,
                    "attacker_instance_id": monster["instance_id"],
                    "remaining_count": remaining,
                }
            )
            if len(breaks) > 8:
                del breaks[:-8]
        else:
            damage = max(0, current_stats(state, monster["instance_id"])["atk"])
            change_life_points(state, player, -damage)
        state.setdefault("battle", {})["attack_cancelled"] = True

    register("t-magic-cylinder", magic_cylinder)

    # t-ring-of-destruction — Vòng Hủy Diệt: khi đối thủ tuyên bố tấn công, nhắm quái thú đang tấn công, phá hủy nó và gây thiệt hại ATK vào LP đối thủ.
    def ring_condition(state: Mapping[str, Any], context: EffectContext) -> bool:
        target = attacker(state, context)
        return bool(
            _can_activate_set_trap(state, context)
            and target is not None
            and not _is_protected(state, target[0], context.player)
        )

    def ring_of_destruction(state: dict[str, Any], context: EffectContext) -> None:
        target = attacker(state, context)
        if not target:
            return
        attacking_player, attacking_monster = target
        if _is_protected(state, attacking_player, context.player):
            return
        damage = max(0, current_stats(state, attacking_monster["instance_id"])["atk"])
        destroyed = destroy_card(
            state, attacking_monster["instance_id"], by_player=context.player
        )
        if destroyed and not state.get("over"):
            change_life_points(state, attacking_player, -damage)

    register(
        "t-ring-of-destruction",
        ring_of_destruction,
        condition=ring_condition,
    )

    # t-skull-dice — Xúc Xắc Tiểu Quỷ: khi đối thủ tấn công, chia ATK/DEF quái thú đối thủ theo số nút xúc xắc.
    register(
        "t-skull-dice",
        lambda state, context: _apply_dice_stat_modifier(
            state, context, opponent_of(context.player), "divide", rng
        ),
    )

    # Thử Thách Kẻ Du Hành — chọn ngẫu nhiên lá trên tay chủ bẫy; sai thì trả quái tấn công về tay.
    register(
        "t-ordeal-of-a-traveler",
        ordeal_of_a_traveler,
        keep=True,
        condition=ordeal_condition,
    )

    # t-waboku — Hòa Bình: chỉ kích hoạt khi quái thú đối phương tấn công quái thú của bạn với ATK cao hơn ATK/DEF mục tiêu, ngăn sát thương và phá hủy trong chiến đấu đến hết lượt.
    def waboku_condition(state: Mapping[str, Any], context: EffectContext) -> bool:
        if not _can_activate_set_trap(state, context):
            return False
        attack_target = attacker(state, context)
        if not attack_target:
            return False
        _, attacking_monster = attack_target
        pending_battle = state.get("pending_battle")
        defender_id = (
            context.payload.get("defender_instance_id")
            or (
                pending_battle.get("defender_instance_id")
                if isinstance(pending_battle, Mapping)
                else None
            )
        )
        if not isinstance(defender_id, str) or not defender_id:
            return False
        defender = find_card(state, defender_id)
        if (
            not defender
            or defender[0] != context.player
            or defender[1] != "monster_zone"
        ):
            return False
        atk_val = current_stats(state, attacking_monster["instance_id"])["atk"]
        def_stats = current_stats(state, defender_id)
        defender_pos = defender[3].get("position", "attack")
        compare_val = def_stats["def"] if defender_pos == "defense" else def_stats["atk"]
        return atk_val > compare_val

    def waboku(state: dict[str, Any], context: EffectContext) -> None:
        state["battle_protection"] = {
            "player": context.player,
            "turn": state["turn"],
        }

    register("t-waboku", waboku, condition=waboku_condition)

    # t-negate-attack — Vô Hiệu Hóa Tấn Công: hủy đòn tấn công và kết thúc Battle Phase.
    def negate_attack(state: dict[str, Any], _context: EffectContext) -> None:
        state.setdefault("battle", {}).update(
            {"attack_cancelled": True, "phase_ended": True}
        )

    register("t-negate-attack", negate_attack)

    # t-scrap-iron-scarecrow — Bù Nhìn Sắt Vụn: hủy đòn tấn công rồi úp lại chính lá này.
    def scarecrow(state: dict[str, Any], context: EffectContext) -> None:
        state.setdefault("battle", {})["attack_cancelled"] = True
        source = find_card(state, context.source_instance_id)
        if source:
            source[3]["face_down"] = True
            pending_battle = state.get("pending_battle") or {}
            payload = context.payload or {}
            seq = int(state.get("scarecrow_event_seq", 0)) + 1
            state["scarecrow_event_seq"] = seq
            events = state.setdefault("last_scarecrow_events", [])
            events.append(
                {
                    "seq": seq,
                    "trap_player": source[0],
                    "trap_zone_index": source[2],
                    "trap_instance_id": source[3].get("instance_id"),
                    "trap_card_id": source[3].get("card_id"),
                    "attacker_player": pending_battle.get("attacker_player")
                    or payload.get("attacker_player"),
                    "attacker_instance_id": pending_battle.get(
                        "attacker_instance_id"
                    )
                    or payload.get("attacker_instance_id"),
                    "defender_instance_id": pending_battle.get(
                        "defender_instance_id"
                    )
                    if "defender_instance_id" in pending_battle
                    else payload.get("defender_instance_id"),
                }
            )
            if len(events) > 12:
                del events[:-12]

    register("t-scrap-iron-scarecrow", scarecrow, keep=True)

    # t-silent-commander — Chỉ Huy Im Lặng: hủy đòn tấn công, kết thúc Battle Phase và rút 2 lá.
    def silent_commander(state: dict[str, Any], context: EffectContext) -> None:
        negate_attack(state, context)
        _draw(state, context.player, 2)

    register("t-silent-commander", silent_commander)

    # t-dragon-capture-jar — Hũ Nhốt Rồng (úp trên sân): tự kích hoạt khi quái thú Rồng đối thủ tấn công;
    # chuyển toàn bộ Rồng ngửa bên sân đối thủ sang Thế Thủ, hủy đòn tấn công và ở lại ngửa trên sân.
    def dragon_capture_jar_attack_condition(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        if not battle_condition(state, context):
            return False
        target = attacker(state, context)
        if not target:
            return False
        attacking_player, attacking_monster = target
        return (
            _is_dragon(attacking_monster)
            and not _is_protected(state, attacking_player, context.player)
        )

    def dragon_capture_jar_on_attack(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        target = attacker(state, context)
        if not target:
            return
        attacking_player, attacking_monster = target
        if not _is_dragon(attacking_monster) or _is_protected(
            state, attacking_player, context.player
        ):
            return
        for monster in _cards(state, attacking_player, "monster_zone"):
            if (
                monster
                and not monster.get("face_down", False)
                and _is_dragon(monster)
            ):
                monster["position"] = "defense"
        state.setdefault("battle", {})["attack_cancelled"] = True

    register(
        "t-dragon-capture-jar",
        dragon_capture_jar_on_attack,
        keep=True,
        condition=dragon_capture_jar_attack_condition,
    )

    # s-shrink — Kính Hiển Vi (úp trên sân): tự kích hoạt khi đối thủ tuyên bố tấn công;
    # giảm một nửa ATK gốc của quái thú tấn công vĩnh viễn rồi vô Mộ trước khi giải quyết chiến đấu.
    def shrink_attack_condition(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        if not battle_condition(state, context):
            return False
        target = attacker(state, context)
        if not target:
            return False
        attacking_player, _attacking_monster = target
        return not _is_protected(state, attacking_player, context.player)

    def shrink_on_attack(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        target = attacker(state, context)
        if not target:
            return
        attacking_player, attacking_monster = target
        if _is_protected(state, attacking_player, context.player):
            return
        updated = add_stat_modifier(
            state,
            target_instance_id=attacking_monster["instance_id"],
            source_instance_id=context.source_instance_id,
            source_card_id=context.card_id,
            owner=context.player,
            stat="atk",
            operation="set",
            value=max(0, attacking_monster["base_atk"] // 2),
            duration={"type": "permanent"},
        )
        _replace_state(state, updated)

    register(
        "s-shrink",
        shrink_on_attack,
        keep=False,
        condition=shrink_attack_condition,
    )

    def gravity_bind_attack_condition(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        if not battle_condition(state, context):
            return False
        target = attacker(state, context)
        if not target:
            return False
        attacking_player, attacking_monster = target
        return (
            _level(attacking_monster) >= 4
            and not _is_protected(state, attacking_player, context.player)
        )

    def gravity_bind_on_attack(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        target = attacker(state, context)
        if not target:
            return
        attacking_player, attacking_monster = target
        if (
            _level(attacking_monster) >= 4
            and not _is_protected(state, attacking_player, context.player)
        ):
            state.setdefault("battle", {})["attack_cancelled"] = True

    register(
        "t-gravity-bind",
        gravity_bind_on_attack,
        keep=True,
        condition=gravity_bind_attack_condition,
    )

    def targeted_bind_attack_condition(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        if not battle_condition(state, context):
            return False
        target = attacker(state, context)
        if not target:
            return False
        attacking_player, _attacking_monster = target
        return not _is_protected(state, attacking_player, context.player)

    def spellbinding_on_attack(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        target = attacker(state, context)
        source = find_card(state, context.source_instance_id)
        if not source or source[1] != "spell_trap_zone":
            return
        if not target:
            _move_to_grave(state, context.source_instance_id)
            return
        attacking_player, attacking_monster = target
        if (
            _is_protected(state, attacking_player, context.player)
            or is_equipped_with_nibelungs_ring(state, attacking_monster.get("instance_id"))
        ):
            _move_to_grave(state, context.source_instance_id)
            return
        source[3]["target_instance_id"] = attacking_monster["instance_id"]
        state.setdefault("battle", {})["attack_cancelled"] = True

    def shadow_spell_on_attack(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        target = attacker(state, context)
        source = find_card(state, context.source_instance_id)
        if not source or source[1] != "spell_trap_zone":
            return
        if not target:
            _move_to_grave(state, context.source_instance_id)
            return
        attacking_player, attacking_monster = target
        if (
            _is_protected(state, attacking_player, context.player)
            or is_equipped_with_nibelungs_ring(state, attacking_monster.get("instance_id"))
        ):
            _move_to_grave(state, context.source_instance_id)
            return
        target_id = attacking_monster["instance_id"]
        source[3]["target_instance_id"] = target_id
        updated = add_stat_modifier(
            state,
            target_instance_id=target_id,
            source_instance_id=context.source_instance_id,
            source_card_id=context.card_id,
            owner=context.player,
            stat="atk",
            operation="decrease",
            value=700,
            duration={"type": "source_or_target_leaves_field"},
        )
        _replace_state(state, updated)
        state.setdefault("battle", {})["attack_cancelled"] = True

    register(
        "t-spellbinding-circle",
        spellbinding_on_attack,
        keep=True,
        condition=targeted_bind_attack_condition,
    )
    register(
        "t-shadow-spell",
        shadow_spell_on_attack,
        keep=True,
        condition=targeted_bind_attack_condition,
    )
    register(
        "t-nightmare-wheel",
        spellbinding_on_attack,
        keep=True,
        condition=targeted_bind_attack_condition,
    )

    def kunai_with_chain_on_attack(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        target = attacker(state, context)
        source = find_card(state, context.source_instance_id)
        if not source or source[1] != "spell_trap_zone":
            return
        if not target:
            _move_to_grave(state, context.source_instance_id)
            return
        attacking_player, attacking_monster = target
        if (
            _is_protected(state, attacking_player, context.player)
            or is_equipped_with_nibelungs_ring(state, attacking_monster.get("instance_id"))
        ):
            _move_to_grave(state, context.source_instance_id)
            return

        attacker_id = attacking_monster["instance_id"]
        state.setdefault("battle", {})["attack_cancelled"] = True

        ally_face_up = [
            m
            for m in state["players"][context.player]["monster_zone"]
            if m and not m.get("face_down", False)
        ]
        # Trường hợp 1: Sân chủ lá bẫy không có quái thú ngửa -> khóa xiềng xích quái thú tấn công ngay
        if not ally_face_up:
            source[3]["target_instance_id"] = attacker_id
            source[3]["equip_target_instance_id"] = None
            return

        # Trường hợp 2 (AI): tự chọn quái thú ngửa có ATK cao nhất để trang bị +500 ATK
        if is_ai_controlled(state, context.player):
            best_ally = max(
                ally_face_up,
                key=lambda m: current_stats(state, m["instance_id"])["atk"],
            )
            _apply_kunai_with_chain_resolution(
                state,
                context.player,
                context.source_instance_id,
                attacker_id,
                best_ally["instance_id"],
            )
            return

        # Trường hợp 2 (Người chơi): mở pop-up bắt buộc chọn 1 quái thú ngửa bên sân mình
        source[3]["target_instance_id"] = None
        source[3]["equip_target_instance_id"] = None
        state["pending_decision"] = {
            "type": "kunai_equip_select",
            "player": context.player,
            "source_instance_id": context.source_instance_id,
            "effect_card_id": "t-kunai-with-chain",
            "attacker_instance_id": attacker_id,
            "min_count": 1,
            "max_count": 1,
            "eligible_target_instance_ids": [m["instance_id"] for m in ally_face_up],
        }

    register(
        "t-kunai-with-chain",
        kunai_with_chain_on_attack,
        keep=True,
        condition=targeted_bind_attack_condition,
    )

    def magical_trick_mirror_attack_condition(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        return bool(
            _magical_trick_mirror_eligible_spells(state, context.player, registry)
        )

    def magical_trick_mirror_on_attack(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        source = find_card(state, context.source_instance_id)
        if not source or source[1] != "spell_trap_zone":
            return
        eligible_spells = _magical_trick_mirror_eligible_spells(
            state, context.player, registry
        )
        if not eligible_spells:
            _move_to_grave(state, context.source_instance_id)
            return
        if is_ai_controlled(state, context.player):
            priority_ids = (
                "s-raigeki",
                "s-dark-hole",
                "s-pot-of-greed",
                "s-monster-reborn",
                "s-harpies-feather-duster",
                "s-heavy-storm",
                "s-swords-of-revealing-light",
            )
            best_spell = next(
                (
                    card
                    for pid in priority_ids
                    for card in eligible_spells
                    if card.get("card_id") == pid
                ),
                eligible_spells[-1],
            )
            _execute_magical_trick_mirror_spell(
                state,
                context.player,
                context.source_instance_id,
                best_spell["instance_id"],
                registry,
            )
            return
        source[3]["face_down"] = False
        state["pending_decision"] = {
            "type": "select_graveyard_card",
            "player": context.player,
            "count": 1,
            "target_mode": "grave-opponent-spell",
            "source_instance_id": context.source_instance_id,
            "effect_card_id": "t-magical-trick-mirror",
            "eligible_target_instance_ids": [
                card["instance_id"] for card in eligible_spells
            ],
            "eligible_cards": [deepcopy(card) for card in eligible_spells],
        }

    register(
        "t-magical-trick-mirror",
        magical_trick_mirror_on_attack,
        keep=True,
        condition=magical_trick_mirror_attack_condition,
    )

    def compulsory_evacuation_on_attack(
        state: dict[str, Any], context: EffectContext
    ) -> None:
        target = attacker(state, context)
        if not target:
            return
        attacking_player, attacking_monster = target
        if (
            _is_protected(state, attacking_player, context.player)
            or is_equipped_with_nibelungs_ring(state, attacking_monster.get("instance_id"))
        ):
            return
        _return_monster_to_controller_hand(state, attacking_player, attacking_monster)
        state.setdefault("battle", {})["attack_cancelled"] = True

    register(
        "t-compulsory-evacuation-device",
        compulsory_evacuation_on_attack,
        condition=targeted_bind_attack_condition,
    )

    def crush_card_virus_can_activate(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        return bool(
            battle_condition(state, context)
            and _is_crush_card_virus_attack_target(
                state,
                context.player,
                context.payload.get("defender_instance_id"),
            )
        )

    def crush_card_virus(state: dict[str, Any], context: EffectContext) -> None:
        source = find_card(state, context.source_instance_id)
        target_id = context.payload.get("defender_instance_id")
        if (
            not source
            or source[1] != "spell_trap_zone"
            or not isinstance(target_id, str)
            or not _is_crush_card_virus_attack_target(
                state, context.player, target_id
            )
        ):
            return
        source[3]["face_down"] = False
        source[3]["crush_card_virus_armed"] = True
        source[3]["crush_card_virus_target_instance_id"] = target_id

    registry.register(
        EffectDefinition(
            card_id=CRUSH_CARD_VIRUS_ID,
            effect_id="attack",
            effect_type="trigger",
            speed=2,
            resolve=crush_card_virus,
            can_activate=crush_card_virus_can_activate,
            source_zones=frozenset({"spell_trap_zone"}),
            phases=frozenset({"battle"}),
            can_chain=True,
            discard_source_after_resolution=True,
        )
    )


def _register_cloning_trap(registry: EffectRegistry) -> None:
    def target_is_valid(
        state: Mapping[str, Any],
        target_instance_id: str,
        context: EffectContext,
    ) -> bool:
        target = find_card(state, target_instance_id)
        return bool(
            target
            and target[0] == opponent_of(context.player)
            and target[1] == "monster_zone"
            and target[3].get("category") in {"monster", "fusion"}
            and not target[3].get("face_down", False)
            and target[3].get("summon_method") in {"normal", "tribute", "special"}
            and target[3].get("summoned_turn") == state["turn"]
            and _empty_monster_zone(state, context.player) is not None
        )

    def can_activate(
        state: Mapping[str, Any], context: EffectContext
    ) -> bool:
        target_id = context.target_instance_ids[0] if context.target_instance_ids else None
        activation = state.get("_cloning_activation")
        return bool(
            activation
            and activation.get("player") == context.player
            and activation.get("source_instance_id") == context.source_instance_id
            and activation.get("summoned_instance_id") == target_id
            and _can_activate_set_trap(state, context)
            and not trap_effect_is_negated(state, context.player)
            and isinstance(target_id, str)
            and target_is_valid(state, target_id, context)
        )

    def resolve(state: dict[str, Any], context: EffectContext) -> None:
        target_id = context.target_instance_ids[0]
        found = find_card(state, target_id)
        zone_index = _empty_monster_zone(state, context.player)
        if not found or zone_index is None:
            return
        original = found[3]
        base_atk = original.get("base_atk", original.get("atk", 0))
        base_def = original.get("base_def", original.get("def", 0))
        token = {
            "instance_id": str(uuid4()),
            "card_id": "token-clone",
            "id": "token-clone",
            "name": "Clone Token",
            "category": "monster",
            "owner": context.player,
            "controller": context.player,
            "is_token": True,
            "token_source_instance_id": target_id,
            "level": deepcopy(original.get("level")),
            "attribute": deepcopy(original.get("attribute")),
            "race": deepcopy(original.get("race")),
            "atk": base_atk,
            "def": base_def,
            "base_atk": base_atk,
            "base_def": base_def,
            "face_down": False,
            "position": "attack",
            "summon_method": "special",
            "summoned_turn": state["turn"],
        }
        for field in ("image", "monsterType"):
            if field in original:
                token[field] = deepcopy(original[field])
        _cards(state, context.player, "monster_zone")[zone_index] = token
        resolve_monster_summon_effects(
            state, context.player, token["instance_id"], "special"
        )

    registry.register(
        EffectDefinition(
            card_id=CLONING_TRAP_ID,
            effect_id="activate",
            effect_type="trigger",
            speed=2,
            resolve=resolve,
            can_activate=can_activate,
            target_is_valid=target_is_valid,
            source_zones=frozenset({"spell_trap_zone"}),
            phases=frozenset({"draw", "standby", "main1", "battle", "main2", "end"}),
            requires_target=True,
            can_chain=True,
            discard_source_after_resolution=True,
        )
    )


def resolve_standby_effects(state: dict[str, Any], phase_player: str) -> None:
    """Resolve the existing Rain of Mercy and Counterbalance standby triggers."""
    if phase_player not in {"player", "ai"}:
        raise DuelRuleError("Người chơi không hợp lệ.")
    monster_count = sum(
        card is not None
        for player in ("player", "ai")
        for card in _cards(state, player, "monster_zone")
    )
    standby_key = (state["turn"], phase_player)
    # Người Đá Dung Nham gây 1000 sát thương cho người đang điều khiển nó.
    for mon_idx, monster in enumerate(_cards(state, phase_player, "monster_zone")):
        if (
            monster
            and (monster.get("clone_dragon_copied_card_id") or monster.get("card_id")) == "m-lava-golem"
            and not monster.get("monster_effects_negated", False)
            and monster.get("last_standby_key") != standby_key
        ):
            monster["last_standby_key"] = standby_key
            lp_before = int(state["players"][phase_player].get("lp", 0))
            change_life_points(state, phase_player, -1000)
            lp_after = int(state["players"][phase_player].get("lp", 0))
            seq = int(state.get("standby_lp_seq") or 0) + 1
            state["standby_lp_seq"] = seq
            lp_events = state.setdefault("last_standby_lp_events", [])
            lp_events.append(
                {
                    "seq": seq,
                    "player": phase_player,
                    "card_id": "m-lava-golem",
                    "source_instance_id": monster.get("instance_id"),
                    "zone_kind": "mon",
                    "zone_index": mon_idx,
                    "lp_delta": -1000,
                    "lp_before": lp_before,
                    "lp_after": lp_after,
                }
            )
            if len(lp_events) > 10:
                del lp_events[:-10]
            if state.get("over"):
                return

    for owner in ("player", "ai"):
        for st_idx, card in enumerate(_cards(state, owner, "spell_trap_zone")):
            if not card or card.get("face_down", False) or card.get("last_standby_key") == standby_key:
                continue
            if card.get("card_id") == "s-rain-of-mercy" and owner == phase_player:
                lp_before = int(state["players"][owner].get("lp", 0))
                change_life_points(state, owner, 1000)
                lp_after = int(state["players"][owner].get("lp", 0))
                card["last_standby_key"] = standby_key
                seq = int(state.get("standby_lp_seq") or 0) + 1
                state["standby_lp_seq"] = seq
                lp_events = state.setdefault("last_standby_lp_events", [])
                lp_events.append(
                    {
                        "seq": seq,
                        "player": owner,
                        "card_id": "s-rain-of-mercy",
                        "source_instance_id": card.get("instance_id"),
                        "zone_kind": "st",
                        "zone_index": st_idx,
                        "lp_delta": 1000,
                        "lp_before": lp_before,
                        "lp_after": lp_after,
                    }
                )
                if len(lp_events) > 10:
                    del lp_events[:-10]
            elif card.get("card_id") == "s-dangerous-machine-type-6" and owner == phase_player:
                card["last_standby_key"] = standby_key
                opponent = opponent_of(owner)
                forced_roll = state.pop("next_dangerous_machine_roll", None)
                roll = int(forced_roll) if isinstance(forced_roll, int) and 1 <= forced_roll <= 6 else random.randint(1, 6)
                zone_index = next(
                    (
                        idx
                        for idx, slot in enumerate(_cards(state, owner, "spell_trap_zone"))
                        if slot and slot.get("instance_id") == card.get("instance_id")
                    ),
                    0,
                )
                outcome = "noop"
                affected_ids: list[str] = []
                affected_zone_kind: str | None = None
                affected_zone_index: int | None = None

                if roll == 1:
                    opp_deck = _cards(state, opponent, "deck")
                    if opp_deck:
                        top_card = opp_deck[-1]
                        move_card(state, top_card["instance_id"], opponent, "graveyard")
                        outcome = "mill"
                        affected_ids = [top_card["instance_id"]]
                elif roll == 2:
                    opp_hand = _cards(state, opponent, "hand")
                    if opp_hand:
                        chosen = random.choice(opp_hand)
                        move_card(state, chosen["instance_id"], opponent, "graveyard")
                        outcome = "discard"
                        affected_ids = [chosen["instance_id"]]
                elif roll == 3:
                    next_drawn_state, drawn_cards = draw_cards(state, owner, 2)
                    _replace_state(state, next_drawn_state)
                    outcome = "draw_self"
                    affected_ids = [c["instance_id"] for c in drawn_cards if c.get("instance_id")]
                elif roll == 4:
                    next_drawn_state, drawn_cards = draw_cards(state, opponent, 1)
                    _replace_state(state, next_drawn_state)
                    outcome = "draw_opp"
                    affected_ids = [c["instance_id"] for c in drawn_cards if c.get("instance_id")]
                elif roll == 5:
                    opp_monsters = [
                        (idx, m)
                        for idx, m in enumerate(_cards(state, opponent, "monster_zone"))
                        if m is not None
                    ]
                    if opp_monsters and not _is_protected(state, opponent, owner):
                        if len(opp_monsters) == 1 or is_ai_controlled(state, owner):
                            if len(opp_monsters) == 1:
                                target_idx, target_mon = opp_monsters[0]
                            else:
                                # AI ưu tiên phá hủy quái thú ngửa có ATK cao nhất
                                target_idx, target_mon = max(
                                    opp_monsters,
                                    key=lambda item: (
                                        0 if item[1].get("face_down", False) else 1,
                                        int(item[1].get("atk") or 0),
                                    ),
                                )
                            if destroy_card(state, target_mon["instance_id"], by_player=owner):
                                outcome = "destroy_monster"
                                affected_ids = [target_mon["instance_id"]]
                                affected_zone_kind = "mon"
                                affected_zone_index = target_idx
                        else:
                            outcome = "choose_monster"
                            state["pending_decision"] = {
                                "type": "select_field_cards",
                                "player": owner,
                                "source_instance_id": card["instance_id"],
                                "effect_card_id": "s-dangerous-machine-type-6",
                                "min_count": 1,
                                "max_count": 1,
                                "target_mode": "field-opponent-monster",
                                "target_player": opponent,
                            }
                elif roll == 6:
                    opp_st_targets = [
                        (idx, "st", st_card)
                        for idx, st_card in enumerate(_cards(state, opponent, "spell_trap_zone"))
                        if st_card is not None
                    ] + [
                        (0, "fieldZone", f_card)
                        for f_card in state["players"][opponent].get("field_zone", [])
                        if f_card is not None and f_card.get("card_id") != "s-the-seal-of-orichalcos"
                    ]
                    if opp_st_targets and not _is_protected(state, opponent, owner):
                        if len(opp_st_targets) == 1 or is_ai_controlled(state, owner):
                            target_idx, target_kind, target_st = (
                                opp_st_targets[0]
                                if len(opp_st_targets) == 1
                                else random.choice(opp_st_targets)
                            )
                            if destroy_card(state, target_st["instance_id"], by_player=owner):
                                outcome = "destroy_spell_trap"
                                affected_ids = [target_st["instance_id"]]
                                affected_zone_kind = target_kind
                                affected_zone_index = target_idx
                        else:
                            outcome = "choose_spell_trap"
                            state["pending_decision"] = {
                                "type": "select_field_cards",
                                "player": owner,
                                "source_instance_id": card["instance_id"],
                                "effect_card_id": "s-dangerous-machine-type-6",
                                "min_count": 1,
                                "max_count": 1,
                                "target_mode": "field-opponent-spell-trap",
                                "target_player": opponent,
                            }

                seq = int(state.get("dangerous_machine_seq") or 0) + 1
                state["dangerous_machine_seq"] = seq
                events = state.setdefault("last_dangerous_machine_events", [])
                events.append(
                    {
                        "seq": seq,
                        "player": owner,
                        "source_instance_id": card.get("instance_id"),
                        "zone_index": zone_index,
                        "roll": roll,
                        "outcome": outcome,
                        "affected_instance_ids": affected_ids,
                        "affected_zone_kind": affected_zone_kind,
                        "affected_zone_index": affected_zone_index,
                    }
                )
                if len(events) > 10:
                    del events[:-10]
                if state.get("over"):
                    return
            elif card.get("card_id") == "s-counterbalance-card" and owner != phase_player:
                opponent = opponent_of(owner)
                deck = _cards(state, opponent, "deck")
                for _ in range(min(monster_count, len(deck))):
                    move_card(state, deck[-1]["instance_id"], opponent, "graveyard")
                card["last_standby_key"] = standby_key
            elif card.get("card_id") == "t-life-shaver" and owner == phase_player:
                elapsed_turns = max(
                    1,
                    state["turn"] - int(card.get("set_turn", state["turn"])),
                )
                opponent = opponent_of(owner)
                for _ in range(min(elapsed_turns, len(_cards(state, opponent, "hand")))):
                    hand_card = _cards(state, opponent, "hand")[0]
                    move_card(
                        state,
                        hand_card["instance_id"],
                        opponent,
                        "graveyard",
                    )
                card["last_standby_key"] = standby_key
    for owner in ("player", "ai"):
        for card in _cards(state, owner, "spell_trap_zone"):
            if (
                not card
                or card.get("face_down", False)
                or card.get("card_id")
                not in {"s-mask-of-the-accursed", "t-nightmare-wheel"}
                or card.get("last_standby_key") == standby_key
            ):
                continue
            if card["card_id"] == "t-nightmare-wheel" and owner == phase_player:
                continue
            target = find_card(state, card.get("target_instance_id"))
            if not target or target[1] != "monster_zone":
                continue
            card["last_standby_key"] = standby_key
            damaged_player = (
                target[0]
                if card["card_id"] == "s-mask-of-the-accursed"
                else opponent_of(owner)
            )
            change_life_points(state, damaged_player, -500)
            if state.get("over"):
                return


def resolve_end_phase_effects(state: dict[str, Any], ending_player: str) -> None:
    """Resolve temporary control and Swords' three-opponent-turn duration."""
    if ending_player not in {"player", "ai"}:
        raise DuelRuleError("Người chơi không hợp lệ.")
    for controller in ("player", "ai"):
        for monster in list(_cards(state, controller, "monster_zone")):
            temporary = monster.get("temporary_control") if monster else None
            if not temporary or temporary.get("turn") != state["turn"]:
                continue
            destination_player = temporary.get("return_to")
            if destination_player not in {"player", "ai"}:
                raise DuelRuleError("Thông tin quyền điều khiển tạm thời không hợp lệ.")
            destination_index = temporary.get("zone_index")
            if (
                not isinstance(destination_index, int)
                or isinstance(destination_index, bool)
                or not 0 <= destination_index < 5
                or _cards(state, destination_player, "monster_zone")[destination_index]
            ):
                destination_index = _empty_monster_zone(state, destination_player)
            monster.pop("temporary_control", None)
            if destination_index is None:
                move_card(
                    state,
                    monster["instance_id"],
                    destination_player,
                    "graveyard",
                )
            else:
                move_card(
                    state,
                    monster["instance_id"],
                    destination_player,
                    "monster_zone",
                    destination_index=destination_index,
                )

    for owner in ("player", "ai"):
        for spell in list(_cards(state, owner, "spell_trap_zone")):
            if (
                not spell
                or spell.get("card_id") != "s-swords-of-revealing-light"
                or spell.get("face_down", False)
                or owner == ending_player
            ):
                continue
            opponent_ends = spell.get("opponent_ends", 0) + 1
            if opponent_ends >= 3:
                destroy_card(state, spell["instance_id"])
            else:
                spell["opponent_ends"] = opponent_ends
    if ending_player == state["turn_player"]:
        # Thần Rồng Osiris: trong Giai đoạn Kết thúc, nếu được Triệu hồi Đặc biệt thì đưa vào Mộ.
        for owner in ("player", "ai"):
            for monster in list(_cards(state, owner, "monster_zone")):
                if (
                    not monster
                    or monster.get("card_id") != "m-slifer-the-sky-dragon"
                    or monster.get("face_down", False)
                    or monster.get("summon_method") != "special"
                    or monster_effects_are_negated(state, monster["instance_id"])
                ):
                    continue
                _move_to_grave(state, monster["instance_id"])
        # Rồng Hủy Diệt Gandora: tự gửi vào Mộ nếu được Triệu hồi Thường/Lật lượt này.
        for owner in ("player", "ai"):
            for monster in list(_cards(state, owner, "monster_zone")):
                if (
                    not monster
                    or monster.get("card_id") != GANDORA_ID
                    or monster.get("monster_effects_negated", False)
                    or not (
                        (
                            monster.get("summoned_turn") == state["turn"]
                            and monster.get("summon_method") in {"normal", "tribute"}
                        )
                        or monster.get("flip_summoned_turn") == state["turn"]
                    )
                ):
                    continue
                _move_to_grave(state, monster["instance_id"])
    if ending_player == state["turn_player"]:
        state["effect_protection"] = {
            player: turn
            for player, turn in state.get("effect_protection", {}).items()
            if turn != state["turn"]
        }
        state["card_effect_protection"] = {
            instance_id: turn
            for instance_id, turn in state.get("card_effect_protection", {}).items()
            if turn != state["turn"]
        }
        protection = state.get("battle_protection", {})
        if protection.get("turn") == state["turn"]:
            state.pop("battle_protection", None)
        state["battle_destruction_protection"] = {
            player: turn
            for player, turn in state.get("battle_destruction_protection", {}).items()
            if turn != state["turn"]
        }


def can_declare_attack(
    state: Mapping[str, Any], player: str, monster_instance_id: str
) -> bool:
    if player not in {"player", "ai"}:
        raise DuelRuleError("Người chơi không hợp lệ.")
    found = find_card(state, monster_instance_id)
    if not found or found[0] != player or found[1] != "monster_zone":
        return False
    monster = found[3]
    if (
        monster.get("face_down", False)
        or monster.get("position") == "defense"
        or monster.get("cannot_attack_turn") == state["turn"]
        or monster.get("cannot_attack_until_turn", -1) >= state["turn"]
        or _is_prevented_from_attacking(state, monster_instance_id)
        or _is_battle_locked_by_trap(state, player, monster_instance_id)
    ):
        return False
    opponent = opponent_of(player)
    for card in _cards(state, opponent, "spell_trap_zone"):
        if not card or card.get("face_down", False):
            continue
        if card.get("card_id") == "s-swords-of-revealing-light" and not _is_protected(
            state, player, opponent
        ):
            return False
        if (
            card.get("card_id") == "t-gravity-bind"
            and _level(monster) >= 4
            and not trap_effect_is_negated(state, opponent)
            and not _is_protected(state, player, opponent)
        ):
            return False
        if (
            card.get("card_id") == "t-dragon-capture-jar"
            and _is_dragon(monster)
            and not trap_effect_is_negated(state, opponent)
            and not _is_protected(state, player, opponent)
        ):
            return False
    return True


def can_change_battle_position(
    state: Mapping[str, Any], player: str, monster_instance_id: str
) -> bool:
    if player not in {"player", "ai"}:
        raise DuelRuleError("Người chơi không hợp lệ.")
    found = find_card(state, monster_instance_id)
    if not found or found[0] != player or found[1] != "monster_zone":
        return False
    if found[3].get("cannot_change_position_until_turn", -1) >= state["turn"]:
        return False
    if is_equipped_with_nibelungs_ring(state, monster_instance_id):
        return False
    if _is_battle_locked_by_trap(state, player, monster_instance_id):
        return False
    opponent = opponent_of(player)
    dragon_jar_active = (
        state.get("effect_protection", {}).get(player) != state["turn"]
        and not trap_effect_is_negated(state, opponent)
        and any(
            card
            and card.get("card_id") == "t-dragon-capture-jar"
            and not card.get("face_down", False)
            for card in _cards(state, opponent, "spell_trap_zone")
        )
    )
    return not (dragon_jar_active and _is_dragon(found[3]))


def is_battle_protected(
    state: Mapping[str, Any], player: str, monster_instance_id: str | None = None
) -> bool:
    if player not in {"player", "ai"}:
        raise DuelRuleError("Người chơi không hợp lệ.")
    if (
        monster_instance_id is not None
        and state.get("card_effect_protection", {}).get(monster_instance_id)
        == state["turn"]
    ):
        return True
    protection = state.get("battle_protection", {})
    return (
        protection.get("player") == player
        and protection.get("turn") == state["turn"]
        and not trap_effect_is_negated(state, player)
    )


def is_battle_destruction_protected(
    state: Mapping[str, Any], player: str
) -> bool:
    if player not in {"player", "ai"}:
        raise DuelRuleError("Người chơi không hợp lệ.")
    return (
        state.get("battle_destruction_protection", {}).get(player) == state["turn"]
        or state.get("effect_protection", {}).get(player) == state["turn"]
    )


def _queue_clone_dragon_triggers(
    state: dict[str, Any],
    summoned_player: str,
    monster_instance_id: str,
    summon_method: str,
) -> None:
    if not is_ai_controlled(state, summoned_player):
        return
    if summon_method not in {"normal", "tribute", "special"}:
        return
    summoned = find_card(state, monster_instance_id)
    if (
        not summoned
        or summoned[1] != "monster_zone"
        or summoned[3].get("face_down", False)
        or summoned[0] != summoned_player
    ):
        return
    pending_triggers = state.setdefault("pending_card_triggers", [])
    for clone in _cards(state, summoned_player, "hand"):
        if (
            clone
            and clone.get("card_id") == CLONE_DRAGON_ID
            and not any(
                trigger.get("card_id") == CLONE_DRAGON_ID
                and trigger.get("event") == "summon"
                and trigger.get("source_instance_id") == clone["instance_id"]
                and trigger.get("summoned_instance_id") == monster_instance_id
                for trigger in pending_triggers
            )
        ):
            pending_triggers.append(
                {
                    "card_id": CLONE_DRAGON_ID,
                    "event": "summon",
                    "source_instance_id": clone["instance_id"],
                    "player": summoned_player,
                    "summoned_instance_id": monster_instance_id,
                }
            )


def resolve_monster_summon_effects(
    state: dict[str, Any],
    player: str,
    monster_instance_id: str,
    summon_method: str,
) -> None:
    """Resolve supported summon and Flip effects."""
    if player not in {"player", "ai"}:
        raise DuelRuleError("Người chơi không hợp lệ.")
    summoned = find_card(state, monster_instance_id)
    if not summoned or summoned[1] != "monster_zone":
        return
    if summon_method in {"normal", "tribute", "special"}:
        state.setdefault("summoned_monster_turn", {"player": 0, "ai": 0})[
            player
        ] = state["turn"]
    _queue_trap_hole_triggers(state, player, monster_instance_id, summon_method)
    _queue_clone_dragon_triggers(state, player, monster_instance_id, summon_method)
    card_id = summoned[3].get("card_id")
    if summon_method != "set" and not summoned[3].get("face_down", False):
        assign_field_summon_seq(state, summoned[3])
    if monster_effects_are_negated(state, monster_instance_id):
        if card_id == CHAOS_LEVIANEER_ID:
            summoned[3].pop("levianeer_summon_attributes", None)
        _queue_cloning_triggers(state, player, monster_instance_id, summon_method)
        return
    if (
        card_id == KURIBOH_ID
        and summon_method in {"normal", "tribute", "special", "flip"}
        and not summoned[3].get("face_down", False)
    ):
        shields = state.setdefault("kuriboh_life_shield", {"player": 0, "ai": 0})
        next_shield = int(shields.get(player, 0) or 0) + 1
        shields[player] = next_shield
        seq = int(state.get("kuriboh_life_shield_seq") or 0) + 1
        state["kuriboh_life_shield_seq"] = seq
        shield_events = state.setdefault("last_kuriboh_life_shield_events", [])
        shield_events.append(
            {
                "seq": seq,
                "player": player,
                "kuriboh_instance_id": monster_instance_id,
                "zone_index": summoned[2],
                "shield_count": next_shield,
            }
        )
        if len(shield_events) > 8:
            del shield_events[:-8]
    if summon_method == "flip":
        resolve_flip_effects(state, player, card_id, monster_instance_id)

    if card_id == CHAOS_LEVIANEER_ID:
        attributes = summoned[3].pop("levianeer_summon_attributes", None)
        if (
            summon_method == "special"
            and isinstance(attributes, list)
            and len(attributes) == 2
            and set(attributes) <= {"LIGHT", "DARK"}
        ):
            summoned[3]["cannot_attack_until_turn"] = state["turn"]
            usage_key = f"{player}:{CHAOS_LEVIANEER_ID}:summon-effect"
            if state.get("effect_uses", {}).get(usage_key) != state["turn"]:
                state.setdefault("effect_uses", {})[usage_key] = state["turn"]
                state.setdefault("pending_card_triggers", []).append(
                    {
                        "card_id": CHAOS_LEVIANEER_ID,
                        "source_instance_id": monster_instance_id,
                        "player": player,
                        "attributes": attributes,
                    }
                )

    if (
        card_id == "m-time-wizard"
        and summon_method in {"normal", "tribute", "special", "flip"}
        and not summoned[3].get("face_down", False)
    ):
        coin_has_picture = random.random() < 0.5
        _record_coin_toss(
            state,
            player=player,
            card_id="m-time-wizard",
            source_instance_id=monster_instance_id,
            coin_has_picture=coin_has_picture,
        )
        if coin_has_picture:
            _destroy_monsters(state, opponent_of(player), player)
        else:
            damage_basis = 0
            for monster in list(_cards(state, player, "monster_zone")):
                if not monster:
                    continue
                face_up = not monster.get("face_down", False)
                atk = (
                    current_stats(state, monster["instance_id"])["atk"]
                    if face_up
                    else 0
                )
                destroyed = destroy_card(
                    state,
                    monster["instance_id"],
                    by_player=player,
                )
                if destroyed and face_up:
                    damage_basis += atk
            if damage_basis:
                change_life_points(state, player, -(damage_basis // 2))
        _queue_cloning_triggers(state, player, monster_instance_id, summon_method)
        return

    # Rồng Hỏa Diệm — sau khi Triệu hồi: có thể bỏ 1 Lá Phép để phá hủy hàng sau đối thủ.
    if card_id == "m-burning-dragon" and summon_method in {"normal", "tribute", "special"}:
        spell_cards = [
            card
            for card in _cards(state, player, "hand")
            if card.get("category") == "spell"
        ]
        if spell_cards:
            if is_ai_controlled(state, player):
                if any(_cards(state, opponent_of(player), "spell_trap_zone")):
                    move_card(
                        state,
                        spell_cards[0]["instance_id"],
                        player,
                        "graveyard",
                    )
                    try_negate_opponent_effect_with_lacooda(
                        state,
                        player,
                        lambda target_state: _destroy_backrow(
                            target_state, opponent_of(player), by_player=player
                        ),
                        source_card_id=card_id,
                        source_instance_id=monster_instance_id,
                    )
            else:
                state["pending_decision"] = {
                    "type": "burning_dragon_discard",
                    "player": player,
                    "count": 1,
                    "source_instance_id": monster_instance_id,
                    "effect_card_id": card_id,
                    "discard_category": "spell",
                }

    # Berfomet — Triệu hồi Thường hoặc Đặc biệt: có thể thêm 1 Vua Sư Tử 1 Sừng từ Bộ bài lên tay.
    if (
        card_id == "m-berfomet"
        and summon_method in {"normal", "tribute", "special"}
        and not monster_effects_are_negated(state, monster_instance_id)
    ):
        gazelle = next(
            (
                deck_card
                for deck_card in reversed(_cards(state, player, "deck"))
                if deck_card.get("card_id") == "m-gazelle-king-of-mythical-beasts"
            ),
            None,
        )
        if gazelle is not None:
            if is_ai_controlled(state, player):
                move_card(state, gazelle["instance_id"], player, "hand")
                random.shuffle(_cards(state, player, "deck"))
            else:
                state["pending_decision"] = {
                    "type": "berfomet_prompt",
                    "player": player,
                    "source_instance_id": monster_instance_id,
                    "effect_card_id": "m-berfomet",
                }

    # Ryko, Thợ Săn Lightsworn — Triệu hồi Thường hoặc Đặc biệt: có thể phá hủy 1 lá bài trên sân đối thủ, sau đó gửi 3 lá trên cùng Bộ bài đối thủ vào Mộ.
    if (
        card_id == "m-ryko-lightsworn-hunter"
        and summon_method in {"normal", "tribute", "special"}
        and not monster_effects_are_negated(state, monster_instance_id)
    ):
        opponent = opponent_of(player)
        ryko_candidates = [
            (zone_name, idx, c)
            for zone_name in ("monster_zone", "spell_trap_zone", "field_zone")
            for idx, c in enumerate(state["players"][opponent].get(zone_name) or ())
            if c and c.get("category") in {"monster", "fusion", "spell", "trap"}
        ]
        if len(ryko_candidates) == 1 or (is_ai_controlled(state, player) and ryko_candidates):
            target_zone_name, target_zone_idx, target_card = ryko_candidates[0]
            target_id = target_card["instance_id"]
            source_found = find_card(state, monster_instance_id)
            source_zone_idx = source_found[2] if source_found and source_found[1] == "monster_zone" else 0

            def apply_ryko_auto(target_state: dict[str, Any]) -> None:
                destroyed = destroy_card(target_state, target_id, by_player=player)
                if destroyed:
                    _mill_top_cards(target_state, opponent, 3)
                    r_seq = int(target_state.get("ryko_auto_seq") or 0) + 1
                    target_state["ryko_auto_seq"] = r_seq
                    r_events = target_state.setdefault("last_ryko_auto_events", [])
                    r_events.append(
                        {
                            "seq": r_seq,
                            "player": player,
                            "source_instance_id": monster_instance_id,
                            "source_zone_index": source_zone_idx,
                            "target_player": opponent,
                            "target_instance_id": target_id,
                            "target_zone_kind": (
                                "mon"
                                if target_zone_name == "monster_zone"
                                else ("field" if target_zone_name == "field_zone" else "st")
                            ),
                            "target_zone_index": target_zone_idx,
                        }
                    )
                    if len(r_events) > 10:
                        del r_events[:-10]

            try_negate_opponent_effect_with_lacooda(
                state,
                player,
                apply_ryko_auto,
                target_instance_ids=(target_id,),
                source_card_id=card_id,
                source_instance_id=monster_instance_id,
            )
        elif len(ryko_candidates) >= 2:
            state["pending_decision"] = {
                "type": "select_field_cards",
                "player": player,
                "source_instance_id": monster_instance_id,
                "effect_card_id": card_id,
                "min_count": 0,
                "max_count": 1,
                "target_mode": "field-opponent-card",
                "target_player": opponent,
            }

    # Nhà Vua Hiệp Sĩ — khi Triệu hồi Thường hoặc Đặc biệt trong lúc điều khiển Nữ Hoàng Hiệp Sĩ.
    if (
        card_id == "m-kings-knight"
        and summon_method in {"normal", "special"}
        and not monster_effects_are_negated(state, monster_instance_id)
    ):
        queen_on_field = _face_up_monster(state, player, "m-queens-knight")
        has_jack = any(
            c.get("card_id") == "m-jacks-knight" and _can_be_special_summoned(c)
            for zone_name in ("deck", "hand")
            for c in _cards(state, player, zone_name)
        )
        if queen_on_field and has_jack and _empty_monster_zone(state, player) is not None:
            if is_ai_controlled(state, player):
                jack_entry = next(
                    (
                        ("deck", deck_card)
                        for deck_card in reversed(_cards(state, player, "deck"))
                        if deck_card.get("card_id") == "m-jacks-knight"
                        and _can_be_special_summoned(deck_card)
                    ),
                    None,
                ) or next(
                    (
                        ("hand", hand_card)
                        for hand_card in _cards(state, player, "hand")
                        if hand_card.get("card_id") == "m-jacks-knight"
                        and _can_be_special_summoned(hand_card)
                    ),
                    None,
                )
                if jack_entry and _special_summon(state, player, jack_entry[1]["instance_id"]):
                    if jack_entry[0] == "deck":
                        random.shuffle(_cards(state, player, "deck"))
                    summoned = find_card(state, jack_entry[1]["instance_id"])
                    if summoned and summoned[1] == "monster_zone":
                        summoned[3]["allow_position_change_on_summon_turn"] = True
            else:
                state["pending_decision"] = {
                    "type": "kings_knight_prompt",
                    "player": player,
                    "source_instance_id": monster_instance_id,
                    "effect_card_id": "m-kings-knight",
                }

    # Rồng Mắt Lẻ Tiến Công — Hiến tế triệu hồi phá hủy quái thú đối thủ và gây sát thương.
    if card_id == "m-odd-eyes-advance-dragon" and summon_method in {"tribute", "normal"}:
        candidates = [
            monster
            for monster in _cards(state, opponent_of(player), "monster_zone")
            if monster
        ]
        if is_ai_controlled(state, player) and candidates:
            target = candidates[0]

            def apply_odd_eyes_advance(target_state: dict[str, Any]) -> None:
                atk = current_stats(target_state, target["instance_id"])["atk"]
                destroy_card(target_state, target["instance_id"], by_player=player)
                change_life_points(target_state, opponent_of(player), -atk)

            try_negate_opponent_effect_with_lacooda(
                state,
                player,
                apply_odd_eyes_advance,
                target_instance_ids=(target["instance_id"],),
                source_card_id=card_id,
                source_instance_id=monster_instance_id,
            )
        elif candidates:
            state["pending_decision"] = {
                "type": "select_field_cards",
                "player": player,
                "source_instance_id": monster_instance_id,
                "effect_card_id": card_id,
                "min_count": 1,
                "max_count": 1,
                "target_mode": "field-opponent-monster",
            }

    # Lạc Đà Ba Bướu — hạ sát thương nhận được bằng cách phủ nhận và rút 3 lá.
    if card_id == "m-3-hump-lacooda" and summon_method in {"normal", "tribute", "special", "flip"}:
        state.setdefault("lacooda", {})[player] = monster_instance_id
    if (
        card_id == CRASS_CLOWN_ID
        and summon_method in {"normal", "tribute", "flip", "special"}
    ):
        opposing_player = opponent_of(player)
        targets = [
            card
            for card in _cards(state, opposing_player, "monster_zone")
            if card and card.get("category") in {"monster", "fusion"}
        ]
        if targets:
            if is_ai_controlled(state, player):
                try_negate_opponent_effect_with_lacooda(
                    state,
                    player,
                    lambda target_state: _return_monster_to_owner(
                        target_state, targets[0]["instance_id"], by_player=player
                    ),
                    target_instance_ids=(targets[0]["instance_id"],),
                    source_card_id=card_id,
                    source_instance_id=monster_instance_id,
                )
            else:
                # Chú Hề Ma Quái: khi được Triệu hồi, chọn quái thú đối thủ để trả về tay chủ sở hữu.
                state["pending_decision"] = {
                    "type": "select_field_cards",
                    "player": player,
                    "source_instance_id": monster_instance_id,
                    "effect_card_id": card_id,
                    "min_count": 1,
                    "max_count": 1,
                    "target_mode": "field-opponent-monster",
                    "target_player": opposing_player,
                }
    if (
        card_id == "m-blue-eyes-solid-dragon"
        and summon_method in {"normal", "tribute", "special"}
    ):
        effect_use_key = f"{player}:m-blue-eyes-solid-dragon:summon-negate"
        targets = [
            monster
            for monster in _cards(state, opponent_of(player), "monster_zone")
            if monster
            and monster.get("category") in {"monster", "fusion"}
            and not monster.get("face_down", False)
        ]
        if (
            targets
            and state.get("effect_uses", {}).get(effect_use_key) != state["turn"]
        ):
            source_found = find_card(state, monster_instance_id)
            source_zone_index = source_found[2] if source_found and source_found[1] == "monster_zone" else 0
            if len(targets) == 1 or is_ai_controlled(state, player):
                state.setdefault("effect_uses", {})[effect_use_key] = state["turn"]
                target_id = targets[0]["instance_id"]

                def apply_solid_negate(target_state: dict[str, Any]) -> None:
                    found_target = find_card(target_state, target_id)
                    if found_target:
                        found_target[3]["monster_effects_negated"] = True
                        if (
                            found_target[3].get("card_id")
                            == "m-blue-eyes-alternative-white-dragon"
                        ):
                            found_target[3].pop("name_alias", None)
                        neg_seq = int(target_state.get("solid_dragon_negate_seq") or 0) + 1
                        target_state["solid_dragon_negate_seq"] = neg_seq
                        neg_events = target_state.setdefault("last_solid_dragon_negate_events", [])
                        neg_events.append(
                            {
                                "seq": neg_seq,
                                "player": player,
                                "source_instance_id": monster_instance_id,
                                "source_zone_index": source_zone_index,
                                "auto_triggered": True,
                                "target_player": found_target[0],
                                "target_instance_id": target_id,
                                "target_zone_index": found_target[2],
                            }
                        )
                        if len(neg_events) > 10:
                            del neg_events[:-10]

                try_negate_opponent_effect_with_lacooda(
                    state,
                    player,
                    apply_solid_negate,
                    target_instance_ids=(target_id,),
                    source_card_id=card_id,
                    source_instance_id=monster_instance_id,
                )
            else:
                state["pending_decision"] = {
                    "type": "select_field_cards",
                    "player": player,
                    "source_instance_id": monster_instance_id,
                    "effect_card_id": card_id,
                    "min_count": 1,
                    "max_count": 1,
                    "target_mode": "field-opponent-monster",
                    "target_player": opponent_of(player),
                }
    if card_id == "m-mobius-the-frost-monarch" and summon_method in {
        "normal",
        "tribute",
        "special",
        "flip",
    }:
        opposing_player = opponent_of(player)
        candidates = [
            (zone_name, zone_index, card)
            for zone_name in ("spell_trap_zone", "field_zone")
            for zone_index, card in enumerate(
                state["players"][opposing_player].get(zone_name) or ()
            )
            if card
            and not is_own_nibelungs_ring(card, player)
            and (
                card.get("category") in {"spell", "trap"}
                or _is_union_equipped_spell(card)
            )
        ] + [
            ("spell_trap_zone", zone_index, card)
            for zone_index, card in enumerate(
                state["players"][player].get("spell_trap_zone") or ()
            )
            if card and is_enemy_nibelungs_ring(card, player)
        ]
        if candidates and not monster_effects_are_negated(
            state, monster_instance_id
        ):
            picked = random.sample(candidates, k=min(2, len(candidates)))
            picked_target_ids = [
                card["instance_id"]
                for _, _, card in picked
                if isinstance(card.get("instance_id"), str) and card.get("instance_id")
            ]

            def apply_mobius_destroy(target_state: dict[str, Any]) -> None:
                targets_meta: list[dict[str, Any]] = []
                for zone_name, zone_index, target in picked:
                    target_id = target.get("instance_id")
                    if not isinstance(target_id, str) or not target_id:
                        continue
                    still_there = find_card(target_state, target_id)
                    if not still_there or still_there[1] not in {
                        "spell_trap_zone",
                        "field_zone",
                    }:
                        continue
                    destroyed = destroy_card(
                        target_state, target_id, by_player=player
                    )
                    targets_meta.append(
                        {
                            "target_player": opposing_player,
                            "target_zone": zone_name,
                            "target_zone_index": zone_index,
                            "target_instance_id": target_id,
                            "destroyed": destroyed is not None,
                        }
                    )
                if targets_meta:
                    mobius_card = find_card(target_state, monster_instance_id)
                    source_zone_index = (
                        mobius_card[2]
                        if mobius_card and mobius_card[1] == "monster_zone"
                        else -1
                    )
                    seq = int(target_state.get("mobius_trigger_seq") or 0) + 1
                    target_state["mobius_trigger_seq"] = seq
                    events = target_state.setdefault("last_mobius_triggers", [])
                    events.append(
                        {
                            "seq": seq,
                            "player": player,
                            "source_instance_id": monster_instance_id,
                            "source_zone_index": source_zone_index,
                            "targets": targets_meta,
                        }
                    )
                    if len(events) > 8:
                        del events[:-8]

            try_negate_opponent_effect_with_lacooda(
                state,
                player,
                apply_mobius_destroy,
                target_instance_ids=picked_target_ids,
                source_card_id=card_id,
                source_instance_id=monster_instance_id,
            )
    if card_id == "m-caius-the-shadow-monarch" and summon_method == "tribute":
        # Monarch Bóng Tối chỉ chọn bài đối thủ; không có mục tiêu thì vẫn giữ Triệu hồi.
        opposing_player = opponent_of(player)
        available_targets = [
            card
            for zone in ("monster_zone", "spell_trap_zone")
            for card in _cards(state, opposing_player, zone)
            if card
            and card.get("category") in {"monster", "fusion", "spell", "trap"}
        ]
        if available_targets:
            if is_ai_controlled(state, player):
                target = next(
                    (
                        card for card in available_targets
                        if card.get("category") in {"monster", "fusion"}
                        and card.get("attribute") == "DARK"
                    ),
                    available_targets[0],
                )
                try_negate_opponent_effect_with_lacooda(
                    state,
                    player,
                    lambda target_state: _resolve_caius_target(
                        target_state, player, target["instance_id"]
                    ),
                    target_instance_ids=(target["instance_id"],),
                    source_card_id=card_id,
                    source_instance_id=monster_instance_id,
                )
            else:
                # Monarch Bóng Tối: chỉ chọn một lá trên sân đối thủ để loại bỏ.
                state["pending_decision"] = {
                    "type": "select_field_cards",
                    "player": player,
                    "source_instance_id": monster_instance_id,
                    "effect_card_id": card_id,
                    "min_count": 1,
                    "max_count": 1,
                    "target_mode": "field-card",
                    "target_player": opposing_player,
                }
    # Kẻ Tấn Công Bóng Đêm — khi được Triệu hồi: chọn 1 quái thú đối thủ để phá hủy.
    if card_id == "m-night-assailant" and summon_method in {
        "normal",
        "tribute",
        "special",
        "flip",
    }:
        targets = [
            card
            for card in _cards(state, opponent_of(player), "monster_zone")
            if card
        ]
        if is_ai_controlled(state, player) and targets:
            target_id = targets[0]["instance_id"]

            def apply_night_assailant(target_state: dict[str, Any]) -> None:
                found_target = find_card(target_state, target_id)
                if found_target:
                    found_target[3]["face_down"] = False
                destroy_card(target_state, target_id, by_player=player)

            try_negate_opponent_effect_with_lacooda(
                state,
                player,
                apply_night_assailant,
                target_instance_ids=(target_id,),
                source_card_id=card_id,
                source_instance_id=monster_instance_id,
            )
        elif targets:
            state["pending_decision"] = {
                "type": "select_field_cards",
                "player": player,
                "source_instance_id": monster_instance_id,
                "effect_card_id": card_id,
                "min_count": 1,
                "max_count": 1,
                "target_mode": "field-opponent-monster",
            }
    _queue_cloning_triggers(state, player, monster_instance_id, summon_method)


def resolve_cyber_jar_destruction_effect(
    state: dict[str, Any],
    player: str,
) -> None:
    """Resolve Cyber Jar when destroyed and sent to the Graveyard."""
    if player not in {"player", "ai"}:
        raise DuelRuleError("Người chơi không hợp lệ.")
    opponent = opponent_of(player)

    def apply_cyber_jar_destroy(target_state: dict[str, Any]) -> None:
        for monster in list(_cards(target_state, opponent, "monster_zone")):
            if monster:
                destroy_card(target_state, monster["instance_id"], by_player=player)

    try_negate_opponent_effect_with_lacooda(
        state,
        player,
        apply_cyber_jar_destroy,
        source_card_id="m-cyber-jar",
    )

    drawn_by_owner: dict[str, list[dict[str, Any]]] = {"player": [], "ai": []}
    for owner in (player, opponent):
        if state.get("over"):
            break
        next_state, drawn = draw_cards(state, owner, 5)
        _replace_state(state, next_state)
        apply_draw_triggers(state, owner, len(drawn))
        drawn_by_owner[owner] = [deepcopy(card) for card in drawn]

    summons: list[dict[str, Any]] = []
    if not state.get("over"):
        for owner in (player, opponent):
            for drawn_card in drawn_by_owner[owner]:
                if state.get("over"):
                    break
                instance_id = drawn_card.get("instance_id")
                if not isinstance(instance_id, str) or not instance_id:
                    continue
                found = find_card(state, instance_id)
                if not found or found[0] != owner or found[1] != "hand":
                    continue
                card = found[3]
                if (
                    card.get("category") != "monster"
                    or _level(card) > 4
                    or not _can_be_special_summoned(card)
                ):
                    continue
                slot = _empty_monster_zone(state, owner)
                if slot is None:
                    break
                move_card(
                    state,
                    instance_id,
                    owner,
                    "monster_zone",
                    destination_index=slot,
                )
                summoned = find_card(state, instance_id)
                if summoned:
                    summoned[3]["face_down"] = False
                    summoned[3]["position"] = "defense"
                    summoned[3]["summon_method"] = "special"
                    summoned[3]["summoned_turn"] = state["turn"]
                    summons.append(
                        {
                            "player": owner,
                            "zone_index": slot,
                            "instance_id": instance_id,
                            "card": deepcopy(summoned[3]),
                        }
                    )
                    resolve_monster_summon_effects(
                        state,
                        owner,
                        instance_id,
                        "special",
                    )

    seq = int(state.get("cyber_jar_seq", 0)) + 1
    state["cyber_jar_seq"] = seq
    state.setdefault("last_cyber_jar_events", []).append(
        {
            "seq": seq,
            "player": player,
            "drawn_counts": {
                "player": len(drawn_by_owner["player"]),
                "ai": len(drawn_by_owner["ai"]),
            },
            "summons": summons,
        }
    )


def resolve_flip_effects(
    state: dict[str, Any],
    player: str,
    card_id: str,
    monster_instance_id: str,
) -> None:
    if player not in {"player", "ai"}:
        raise DuelRuleError("Người chơi không hợp lệ.")
    if (
        monster_effects_are_negated(state, monster_instance_id)
        or is_equipped_with_nibelungs_ring(state, monster_instance_id)
    ):
        return
    # Bình Biến Hóa: cả hai người chơi bỏ toàn bộ bài trên tay rồi rút 5 lá.
    if card_id == "m-morphing-jar":
        for owner in ("player", "ai"):
            for card in list(_cards(state, owner, "hand")):
                move_card(state, card["instance_id"], owner, "graveyard")
        for owner in ("player", "ai"):
            _draw(state, owner, 5)
            if state.get("over"):
                return


def resolve_attack_trap(
    engine: DuelEffectEngine,
    state: Mapping[str, Any],
    *,
    attacker_player: str,
    attacker_instance_id: str,
) -> dict[str, Any]:
    """Open a Chain with the first eligible set attack-response Trap or Quick-Play Spell."""
    if attacker_player not in {"player", "ai"}:
        raise DuelRuleError("Người chơi không hợp lệ.")
    defender = opponent_of(attacker_player)
    jinzo_active = trap_effect_is_negated(state, defender)
    pending_battle = state.get("pending_battle")
    defender_instance_id = (
        pending_battle.get("defender_instance_id")
        if isinstance(pending_battle, Mapping)
        else None
    )
    attempted_traps = set(
        pending_battle.get("attempted_attack_traps", [])
        if isinstance(pending_battle, Mapping)
        else ()
    )
    payload = {
        "attacker_player": attacker_player,
        "attacker_instance_id": attacker_instance_id,
        "defender_instance_id": defender_instance_id,
    }
    for allowed_category in ("trap", "spell"):
        if allowed_category == "trap" and jinzo_active:
            continue
        for card in _cards(state, defender, "spell_trap_zone"):
            is_set_card = bool(
                card
                and card.get("face_down", False)
                and card.get("set_turn", 0) < state["turn"]
            )
            is_active_ordeal = bool(
                allowed_category == "trap"
                and card
                and card.get("card_id") == "t-ordeal-of-a-traveler"
                and not card.get("face_down", False)
            )
            if (
                not card
                or card.get("instance_id") in attempted_traps
                or card.get("category") != allowed_category
                or not (is_set_card or is_active_ordeal)
            ):
                continue
            card_id = card.get("card_id")
            if not isinstance(card_id, str):
                continue
            for effect in engine.registry.for_card(card_id):
                if (
                    effect.effect_type != "trigger"
                    or effect.effect_id != "attack"
                    or "spell_trap_zone" not in effect.source_zones
                    or "battle" not in effect.phases
                ):
                    continue
                context = EffectContext(
                    player=defender,
                    source_instance_id=card["instance_id"],
                    card_id=card_id,
                    effect_id=effect.effect_id,
                    target_instance_ids=(),
                    payload=payload,
                )
                if effect.can_activate and not effect.can_activate(state, context):
                    continue
                try:
                    activated = engine.activate(
                        state,
                        player=defender,
                        source_instance_id=card["instance_id"],
                        effect_id=effect.effect_id,
                        payload=payload,
                    )
                    if isinstance(activated.get("pending_battle"), dict):
                        activated["pending_battle"].setdefault(
                            "attempted_attack_traps", []
                        ).append(card["instance_id"])
                    return activated
                except DuelRuleError:
                    continue
    return dict(state)


def complete_pending_discard(
    state: dict[str, Any],
    player: str,
    instance_ids: list[str],
    *,
    defer_tricky_summon: bool = False,
) -> None:
    """Resolve validated hand discards for effects that require a discard."""
    pending = state.get("pending_decision")
    pending_type = pending.get("type") if pending else None
    if (
        not pending
        or pending_type not in {
            "discard",
            "end_phase_discard",
            "tricky_discard",
            "spell_recovery_discard",
            "twin_twisters_discard",
            "burning_dragon_discard",
            "nibelung_draw_discard",
        }
        or pending.get("player") != player
    ):
        raise DuelRuleError("Không có lựa chọn bỏ bài đang chờ.")
    if defer_tricky_summon and pending_type != "tricky_discard":
        raise DuelRuleError("Chỉ có thể hoãn Triệu hồi Tricky sau khi trả chi phí.")
    if (
        not isinstance(instance_ids, list)
        or len(instance_ids) != pending["count"]
        or any(
            not isinstance(instance_id, str) or not instance_id
            for instance_id in instance_ids
        )
        or len(set(instance_ids)) != len(instance_ids)
    ):
        raise DuelRuleError("Cần chọn đúng số lá bài khác nhau.")
    hand_ids = {card["instance_id"] for card in _cards(state, player, "hand")}
    if any(instance_id not in hand_ids for instance_id in instance_ids):
        raise DuelRuleError("Chỉ có thể bỏ lá bài trên tay của mình.")
    source_id = pending.get("source_instance_id")
    if pending_type == "burning_dragon_discard":
        source = find_card(state, source_id)
        spell_id = instance_ids[0]
        spell = find_card(state, spell_id)
        if (
            pending.get("count") != 1
            or pending.get("effect_card_id") != "m-burning-dragon"
            or pending.get("discard_category") != "spell"
            or not source
            or source[0] != player
            or source[1] != "monster_zone"
            or source[3].get("card_id") != "m-burning-dragon"
            or source[3].get("face_down", False)
            or not spell
            or spell[0] != player
            or spell[1] != "hand"
            or spell[3].get("category") != "spell"
        ):
            raise DuelRuleError("Chi phí hoặc điều kiện hiệu ứng Rồng Hỏa Diệm không hợp lệ.")
        move_card(state, spell_id, player, "graveyard")
        _destroy_backrow(state, opponent_of(player), by_player=player)
        state["pending_decision"] = None
        return
    if pending_type == "twin_twisters_discard":
        source = find_card(state, source_id)
        if (
            pending["count"] != 1
            or source_id in instance_ids
            or not source
            or source[0] != player
            or source[1] not in {"hand", "spell_trap_zone"}
            or source[3].get("card_id") != "s-twin-twisters"
        ):
            raise DuelRuleError("Lựa chọn chi phí cho Song Bão không hợp lệ.")
        opponent = opponent_of(player)
        twin_candidates = [
            card
            for card in _cards(state, opponent, "spell_trap_zone")
            if card and not is_own_nibelungs_ring(card, player)
        ] + [
            card
            for card in _cards(state, player, "spell_trap_zone")
            if card and is_enemy_nibelungs_ring(card, player)
        ]
        if not twin_candidates:
            raise DuelRuleError(
                "Song Bão chỉ có thể kích hoạt khi đối thủ có Lá Phép/Bẫy trên sân."
            )
        for instance_id in instance_ids:
            move_card(state, instance_id, player, "graveyard")
        if source[1] == "hand":
            moved_source = move_card(state, source_id, player, "spell_trap_zone")
            moved_source["face_down"] = False
        else:
            source[3]["face_down"] = False
        state["pending_decision"] = None
        state["pending_decision"] = {
            "type": "select_field_cards",
            "player": player,
            "source_instance_id": source_id,
            "effect_card_id": "s-twin-twisters",
            "min_count": 1,
            "max_count": 2,
            "target_mode": "field-opponent-spell-trap",
            "eligible_target_instance_ids": [
                card["instance_id"] for card in twin_candidates
            ],
        }
        return
    if pending_type == "tricky_discard":
        source = find_card(state, source_id)
        if (
            pending["count"] != 1
            or source_id in instance_ids
            or not source
            or source[0] != player
            or source[1] != "hand"
            or source[3].get("card_id") != "m-the-tricky"
        ):
            raise DuelRuleError("Lựa chọn bỏ bài cho Tricky không hợp lệ.")
        if _empty_monster_zone(state, player) is None:
            raise DuelRuleError("Không còn ô Quái thú trống để Triệu hồi Tricky.")
        for instance_id in instance_ids:
            move_card(state, instance_id, player, "graveyard")
        state["pending_decision"] = None
        if defer_tricky_summon:
            return
        # Tricky: sau khi trả chi phí, Triệu hồi ngửa ở tư thế Công kích.
        _special_summon(state, player, source_id)
        return

    if pending_type == "spell_recovery_discard":
        effect_card_id = pending.get("effect_card_id")
        rule = SPELL_RECOVERY_RULES.get(effect_card_id)
        source = find_card(state, source_id)
        if (
            pending["count"] != 2
            or not rule
            or not isinstance(pending.get("eligible_target_instance_ids"), list)
            or not pending["eligible_target_instance_ids"]
            or any(
                not isinstance(instance_id, str) or not instance_id
                for instance_id in pending["eligible_target_instance_ids"]
            )
            or len(set(pending["eligible_target_instance_ids"]))
            != len(pending["eligible_target_instance_ids"])
            or source_id in instance_ids
            or not source
            or source[0] != player
            or source[1] != "hand"
            or source[3].get("category") != "spell"
            or source[3].get("card_id") != effect_card_id
        ):
            raise DuelRuleError("Lựa chọn chi phí cho hiệu ứng thu hồi không hợp lệ.")
        if rule["discard_category"] and any(
            find_card(state, instance_id)[3].get("category")
            != rule["discard_category"]
            for instance_id in instance_ids
        ):
            raise DuelRuleError("Sao Chép Ma Thuật chỉ được bỏ Lá Phép làm chi phí.")
        for instance_id in instance_ids:
            move_card(state, instance_id, player, "graveyard")
        state["pending_decision"] = None
        return

    if pending_type == "nibelung_draw_discard":
        eligible_ids = pending.get("eligible_instance_ids")
        if (
            pending.get("count") != 1
            or not isinstance(eligible_ids, list)
            or not eligible_ids
            or instance_ids[0] not in eligible_ids
        ):
            raise DuelRuleError("Chỉ được bỏ 1 trong các lá Quái Thú vừa rút bởi Chiếc Nhẫn Của Nibelung.")
        chosen = find_card(state, instance_ids[0])
        if (
            not chosen
            or chosen[0] != player
            or chosen[1] != "hand"
            or chosen[3].get("category") not in {"monster", "fusion"}
        ):
            raise DuelRuleError("Lá bài được chọn bỏ không phải Quái Thú hợp lệ.")
        move_card(state, instance_ids[0], player, "graveyard")
        state["pending_decision"] = None
        return

    for instance_id in instance_ids:
        move_card(state, instance_id, player, "graveyard")
    state["pending_decision"] = None
    _move_to_grave(state, source_id)


def _dimension_fusion_eligible_cards(
    state: Mapping[str, Any], player: str
) -> list[dict[str, Any]]:
    return [
        card
        for card in _cards(state, player, "banished")
        if card
        and card.get("category") in {"monster", "fusion"}
        and _can_be_special_summoned(card)
    ]


def _summon_dimension_fusion_monsters(
    state: dict[str, Any], player: str, card_ids: list[str]
) -> None:
    for card_id in card_ids:
        if state.get("over") or _empty_monster_zone(state, player) is None:
            break
        found = find_card(state, card_id)
        if not found or found[0] != player or found[1] != "banished":
            continue
        if _special_summon(state, player, card_id, position="attack", face_down=False):
            summoned = find_card(state, card_id)
            if summoned:
                summoned[3]["allow_position_change_on_summon_turn"] = True


def complete_dimension_fusion_decision(
    state: dict[str, Any],
    player: str,
    *,
    accept: bool | None = None,
    instance_ids: list[str] | None = None,
) -> None:
    """Resolve activator/opponent banished monster selection and prompt for Dimension Fusion."""
    pending = state.get("pending_decision")
    if not pending or pending.get("player") != player:
        raise DuelRuleError("Không có lựa chọn Dung Hợp Đa Chiều đang chờ.")
    ptype = pending.get("type")
    if ptype == "dimension_fusion_prompt":
        if accept is None:
            raise DuelRuleError("Phản hồi Dung Hợp Đa Chiều không hợp lệ.")
        activator = pending.get("activator")
        activator_ids = list(pending.get("activator_selected_ids") or [])
        if not accept:
            source_id = pending.get("source_instance_id")
            state["pending_decision"] = None
            if activator in PLAYER_IDS:
                _summon_dimension_fusion_monsters(state, activator, activator_ids)
            if isinstance(source_id, str) and source_id:
                _move_to_grave(state, source_id)
            return
        candidates = _dimension_fusion_eligible_cards(state, player)
        empty_count = sum(
            1 for slot in _cards(state, player, "monster_zone") if slot is None
        )
        if empty_count <= 0 or not candidates:
            source_id = pending.get("source_instance_id")
            state["pending_decision"] = None
            if activator in PLAYER_IDS:
                _summon_dimension_fusion_monsters(state, activator, activator_ids)
            if isinstance(source_id, str) and source_id:
                _move_to_grave(state, source_id)
            return
        state["pending_decision"] = {
            "type": "dimension_fusion_select",
            "player": player,
            "activator": activator,
            "effect_card_id": "s-dimension-fusion",
            "source_instance_id": pending.get("source_instance_id"),
            "min_count": 1,
            "max_count": min(empty_count, len(candidates)),
            "eligible_target_instance_ids": [c["instance_id"] for c in candidates],
            "eligible_cards": [deepcopy(c) for c in candidates],
            "activator_selected_ids": activator_ids,
            "stage": "opponent",
        }
        return

    if ptype != "dimension_fusion_select":
        raise DuelRuleError("Không có lựa chọn Dung Hợp Đa Chiều đang chờ.")

    eligible_ids = pending.get("eligible_target_instance_ids") or []
    min_count = int(pending.get("min_count", 1) or 1)
    max_count = int(pending.get("max_count", len(eligible_ids)) or len(eligible_ids))
    if (
        not isinstance(instance_ids, list)
        or len(instance_ids) < min_count
        or len(instance_ids) > max_count
        or any(not isinstance(cid, str) or cid not in eligible_ids for cid in instance_ids)
        or len(set(instance_ids)) != len(instance_ids)
    ):
        raise DuelRuleError("Lựa chọn quái thú bị loại bỏ cho Dung Hợp Đa Chiều không hợp lệ.")

    stage = pending.get("stage", "activator")
    if stage == "activator":
        opponent = opponent_of(player)
        opp_candidates = _dimension_fusion_eligible_cards(state, opponent)
        opp_empty = sum(
            1 for slot in _cards(state, opponent, "monster_zone") if slot is None
        )
        opp_eligible = (
            not state.get("over")
            and state["players"][opponent]["lp"] > 0
            and opp_empty > 0
            and bool(opp_candidates)
        )
        if not opp_eligible:
            source_id = pending.get("source_instance_id")
            state["pending_decision"] = None
            _summon_dimension_fusion_monsters(state, player, list(instance_ids))
            if isinstance(source_id, str) and source_id:
                _move_to_grave(state, source_id)
            return
        if opponent == "ai":
            source_id = pending.get("source_instance_id")
            state["pending_decision"] = None
            _summon_dimension_fusion_monsters(state, player, list(instance_ids))
            ranked_opp = sorted(
                opp_candidates,
                key=lambda c: int(c.get("atk") or 0),
                reverse=True,
            )
            ai_ids = [c["instance_id"] for c in ranked_opp[:opp_empty]]
            _summon_dimension_fusion_monsters(state, "ai", ai_ids)
            if isinstance(source_id, str) and source_id:
                _move_to_grave(state, source_id)
            return
        state["pending_decision"] = {
            "type": "dimension_fusion_prompt",
            "player": opponent,
            "activator": player,
            "effect_card_id": "s-dimension-fusion",
            "source_instance_id": pending.get("source_instance_id"),
            "activator_selected_ids": list(instance_ids),
        }
        return

    activator = pending.get("activator")
    activator_ids = list(pending.get("activator_selected_ids") or [])
    source_id = pending.get("source_instance_id")
    state["pending_decision"] = None
    if activator in PLAYER_IDS:
        _summon_dimension_fusion_monsters(state, activator, activator_ids)
    _summon_dimension_fusion_monsters(state, player, list(instance_ids))
    if isinstance(source_id, str) and source_id:
        _move_to_grave(state, source_id)


_CACHED_MIRROR_REGISTRY: EffectRegistry | None = None


def _get_mirror_registry() -> EffectRegistry:
    global _CACHED_MIRROR_REGISTRY
    if _CACHED_MIRROR_REGISTRY is None:
        _CACHED_MIRROR_REGISTRY = build_effect_registry()
    return _CACHED_MIRROR_REGISTRY


def _is_field_spell_card(card: Mapping[str, Any]) -> bool:
    spell_type = str(card.get("spellType") or card.get("spell_type") or "").lower()
    return (
        card.get("card_id") == "s-the-seal-of-orichalcos"
        or "môi trường" in spell_type
        or "field" in spell_type
    )


def _is_persistent_spell_card(card: Mapping[str, Any], effect: EffectDefinition) -> bool:
    spell_type = str(card.get("spellType") or card.get("spell_type") or "").lower()
    return bool(
        getattr(effect, "keep_on_field", False)
        or _is_field_spell_card(card)
        or "liên tục" in spell_type
        or "trang bị" in spell_type
        or "continuous" in spell_type
        or "equip" in spell_type
        or card.get("card_id") in {"s-swords-of-revealing-light", "s-rain-of-mercy", "s-dangerous-machine-type-6"}
    )


def _primary_spell_effect(
    registry: EffectRegistry, card_id: str
) -> EffectDefinition | None:
    effects = list(registry.for_card(card_id))
    for eff in effects:
        if (
            eff.effect_type == "activated"
            and eff.effect_id == "activate"
            and (
                "hand" in eff.source_zones
                or "spell_trap_zone" in eff.source_zones
                or "field_zone" in eff.source_zones
            )
        ):
            return eff
    for eff in effects:
        if eff.effect_type == "activated" and (
            "hand" in eff.source_zones
            or "spell_trap_zone" in eff.source_zones
            or "field_zone" in eff.source_zones
        ):
            return eff
    return None


def _valid_targets_for_mirror_spell(
    sim_state: Mapping[str, Any],
    player: str,
    spell_card: Mapping[str, Any],
    effect: EffectDefinition,
) -> list[str]:
    if not effect.requires_target or not effect.target_is_valid:
        return []
    context = EffectContext(
        player=player,
        source_instance_id=spell_card["instance_id"],
        card_id=spell_card["card_id"],
        effect_id=effect.effect_id,
        target_instance_ids=(),
        payload={},
    )
    candidates: list[dict[str, Any]] = []
    for side in ("player", "ai"):
        for zone in ("monster_zone", "spell_trap_zone", "field_zone", "graveyard", "banished"):
            for item in sim_state["players"][side].get(zone, []):
                if item and isinstance(item, dict) and item.get("instance_id"):
                    if item["instance_id"] == spell_card["instance_id"]:
                        continue
                    candidates.append(item)
    valid: list[str] = []
    for cand in candidates:
        cid = cand["instance_id"]
        try:
            if effect.target_is_valid(sim_state, cid, context):
                valid.append(cid)
        except Exception:
            continue
    return valid


def _magical_trick_mirror_eligible_spells(
    state: Mapping[str, Any], player: str, registry: EffectRegistry
) -> list[dict[str, Any]]:
    opponent = opponent_of(player)
    opp_grave = _cards(state, opponent, "graveyard")
    eligible: list[dict[str, Any]] = []
    for spell_card in opp_grave:
        if not spell_card or spell_card.get("category") != "spell":
            continue
        card_id = spell_card.get("card_id")
        if not isinstance(card_id, str):
            continue
        effect = _primary_spell_effect(registry, card_id)
        if not effect:
            continue
        sim_state = deepcopy(dict(state))
        sim_state["turn_player"] = player
        sim_state["phase"] = "main1"
        sim_state["chain"] = {
            "status": "closed",
            "links": [],
            "priority_player": None,
            "consecutive_passes": 0,
        }
        is_field = _is_field_spell_card(spell_card)
        dest_zone = "field_zone" if is_field else "spell_trap_zone"
        if not is_field:
            slot = _empty_spell_trap_zone(sim_state, player)
            if slot is None:
                slot = 0
                sim_state["players"][player]["spell_trap_zone"][0] = None
            moved = move_card(
                sim_state,
                spell_card["instance_id"],
                player,
                dest_zone,
                destination_index=slot,
            )
        else:
            sim_state["players"][player]["field_zone"][0] = None
            moved = move_card(
                sim_state,
                spell_card["instance_id"],
                player,
                dest_zone,
                destination_index=0,
            )
        moved["face_down"] = False
        valid_targets = _valid_targets_for_mirror_spell(
            sim_state, player, moved, effect
        )
        if effect.requires_target and effect.target_is_valid and not valid_targets:
            continue
        ctx = EffectContext(
            player=player,
            source_instance_id=moved["instance_id"],
            card_id=card_id,
            effect_id=effect.effect_id,
            target_instance_ids=tuple(valid_targets[:1]) if valid_targets else (),
            payload={},
        )
        if effect.can_activate:
            try:
                if not effect.can_activate(sim_state, ctx):
                    continue
            except Exception:
                continue
        eligible.append(spell_card)
    return eligible


def _execute_magical_trick_mirror_spell(
    state: dict[str, Any],
    player: str,
    source_instance_id: str,
    spell_instance_id: str,
    registry: EffectRegistry,
) -> None:
    trap_found = find_card(state, source_instance_id)
    target_found = find_card(state, spell_instance_id)
    if not target_found or target_found[1] != "graveyard":
        if trap_found and trap_found[1] == "spell_trap_zone":
            _move_to_grave(state, source_instance_id)
        return
    spell_card = target_found[3]
    card_id = spell_card.get("card_id")
    if not isinstance(card_id, str):
        if trap_found and trap_found[1] == "spell_trap_zone":
            _move_to_grave(state, source_instance_id)
        return
    effect = _primary_spell_effect(registry, card_id)
    if not effect:
        if trap_found and trap_found[1] == "spell_trap_zone":
            _move_to_grave(state, source_instance_id)
        return

    is_field = _is_field_spell_card(spell_card)
    if is_field:
        existing_field = state["players"][player]["field_zone"][0]
        if existing_field:
            destroy_card(state, existing_field["instance_id"], by_player=player)
        dest_zone = "field_zone"
        dest_index = 0
    else:
        slot = _empty_spell_trap_zone(state, player)
        if slot is None:
            if trap_found and trap_found[1] == "spell_trap_zone":
                _move_to_grave(state, source_instance_id)
                slot = _empty_spell_trap_zone(state, player)
        if slot is None:
            return
        dest_zone = "spell_trap_zone"
        dest_index = slot

    moved = move_card(
        state,
        spell_instance_id,
        player,
        dest_zone,
        destination_index=dest_index,
    )
    moved["face_down"] = False
    moved["effect_active"] = True

    stays_on_field = _is_persistent_spell_card(moved, effect)
    seq = int(state.get("mirror_spell_event_seq", 0) or 0) + 1
    state["mirror_spell_event_seq"] = seq
    events = state.setdefault("last_mirror_spell_events", [])
    events.append(
        {
            "seq": seq,
            "player": player,
            "trap_instance_id": source_instance_id,
            "spell_instance_id": moved["instance_id"],
            "spell_card": deepcopy(moved),
            "zone_kind": "field" if is_field else "st",
            "zone_index": dest_index,
            "stays_on_field": stays_on_field,
        }
    )
    if len(events) > 10:
        del events[:-10]

    valid_targets = _valid_targets_for_mirror_spell(state, player, moved, effect)
    chosen_targets: tuple[str, ...] = ()
    if valid_targets:
        def _target_score(tid: str) -> int:
            loc = find_card(state, tid)
            if not loc:
                return 0
            return int(loc[3].get("atk") or 0)
        best_tid = max(valid_targets, key=_target_score)
        chosen_targets = (best_tid,)

    ctx = EffectContext(
        player=player,
        source_instance_id=moved["instance_id"],
        card_id=card_id,
        effect_id=effect.effect_id,
        target_instance_ids=chosen_targets,
        payload={},
    )
    if effect.on_activate:
        effect.on_activate(state, ctx)
    effect.resolve(state, ctx)

    after_loc = find_card(state, moved["instance_id"])
    if (
        after_loc
        and after_loc[1] == "spell_trap_zone"
        and not stays_on_field
        and not state.get("pending_decision")
    ):
        move_card(
            state,
            moved["instance_id"],
            moved["owner"],
            "graveyard",
        )

    trap_after = find_card(state, source_instance_id)
    if trap_after and trap_after[1] == "spell_trap_zone":
        _move_to_grave(state, source_instance_id)

    pending_battle = state.get("pending_battle")
    if isinstance(pending_battle, Mapping):
        attacker_id = pending_battle.get("attacker_instance_id")
        attacker_loc = find_card(state, attacker_id) if attacker_id else None
        if not attacker_loc or attacker_loc[1] != "monster_zone":
            state.setdefault("battle", {})["attack_cancelled"] = True


def _apply_kunai_with_chain_resolution(
    state: dict[str, Any],
    player: str,
    source_instance_id: str,
    attacker_instance_id: str | None,
    ally_instance_id: str,
) -> None:
    source = find_card(state, source_instance_id)
    if not source or source[1] != "spell_trap_zone":
        return
    attacker_found = find_card(state, attacker_instance_id) if attacker_instance_id else None
    locked_id = (
        attacker_found[3]["instance_id"]
        if attacker_found and attacker_found[1] == "monster_zone"
        else None
    )
    ally_found = find_card(state, ally_instance_id)
    equip_id = (
        ally_found[3]["instance_id"]
        if ally_found and ally_found[1] == "monster_zone" and ally_found[0] == player
        else None
    )
    source[3]["target_instance_id"] = locked_id
    source[3]["equip_target_instance_id"] = equip_id
    pre_boost_atk = None
    post_boost_atk = None
    if equip_id:
        pre_boost_atk = int(current_stats(state, equip_id)["atk"])
        updated = add_stat_modifier(
            state,
            target_instance_id=equip_id,
            source_instance_id=source_instance_id,
            source_card_id="t-kunai-with-chain",
            owner=player,
            stat="atk",
            operation="increase",
            value=500,
            duration={"type": "source_or_target_leaves_field"},
        )
        _replace_state(state, updated)
        post_boost_atk = int(current_stats(state, equip_id)["atk"])
    if not locked_id and not equip_id:
        _move_to_grave(state, source_instance_id)
        return
    seq = int(state.get("kunai_chain_event_seq", 0)) + 1
    state["kunai_chain_event_seq"] = seq
    state.setdefault("last_kunai_chain_events", []).append(
        {
            "seq": seq,
            "player": player,
            "source_instance_id": source_instance_id,
            "attacker_instance_id": locked_id,
            "equip_target_instance_id": equip_id,
            "pre_boost_atk": pre_boost_atk,
            "post_boost_atk": post_boost_atk,
        }
    )


def complete_pending_card_selection(
    state: dict[str, Any], player: str, instance_ids: list[str]
) -> None:
    """Resolve validated field, deck, or Graveyard choices for card effects."""
    pending = state.get("pending_decision")
    if (
        pending
        and pending.get("type") == "blue_flame_swordsman_select"
        and pending.get("player") == player
    ):
        eligible = list(pending.get("eligible_target_instance_ids") or [])
        if not isinstance(instance_ids, list) or len(instance_ids) > 1:
            raise DuelRuleError("Hãy chọn tối đa 1 quái thú ngửa khác trên sân của bạn.")
        state["pending_decision"] = None
        if not instance_ids:
            return
        if instance_ids[0] not in eligible:
            raise DuelRuleError("Quái thú được chọn không hợp lệ cho hiệu ứng Tay Kiếm Lửa Xanh.")
        apply_blue_flame_swordsman_transfer(
            state,
            player,
            pending["source_instance_id"],
            instance_ids[0],
        )
        return
    if (
        pending
        and pending.get("type") == "kunai_equip_select"
        and pending.get("player") == player
    ):
        eligible = list(pending.get("eligible_target_instance_ids") or [])
        if (
            not isinstance(instance_ids, list)
            or len(instance_ids) != 1
            or instance_ids[0] not in eligible
        ):
            raise DuelRuleError("Hãy chọn đúng 1 quái thú ngửa trên sân của bạn để trang bị Boomerang Sắt.")
        state["pending_decision"] = None
        _apply_kunai_with_chain_resolution(
            state,
            player,
            pending["source_instance_id"],
            pending.get("attacker_instance_id"),
            instance_ids[0],
        )
        return
    if (
        pending
        and pending.get("type") == "dimension_fusion_select"
        and pending.get("player") == player
    ):
        complete_dimension_fusion_decision(state, player, instance_ids=instance_ids)
        return
    if (
        pending
        and pending.get("type") == "select_deck_card"
        and pending.get("player") == player
        and pending.get("effect_card_id") == "s-summon-dice"
    ):
        source_id = pending.get("source_instance_id")
        eligible_target_ids = pending.get("eligible_target_instance_ids")
        if (
            pending.get("target_mode") != "summon-dice-summon"
            or not isinstance(eligible_target_ids, list)
            or not isinstance(instance_ids, list)
            or len(instance_ids) > 1
            or any(not isinstance(target_id, str) or not target_id for target_id in instance_ids)
        ):
            raise DuelRuleError("Lựa chọn quái thú cho Xúc Xắc Triệu Hồi không hợp lệ.")
        if not instance_ids:
            state["pending_decision"] = None
            source = find_card(state, source_id)
            if source and source[1] == "spell_trap_zone":
                move_card(state, source[3]["instance_id"], source[3]["owner"], "graveyard")
            return
        target_id = instance_ids[0]
        target = find_card(state, target_id)
        if (
            target_id not in eligible_target_ids
            or not target
            or target[0] != player
            or target[1] not in {"deck", "hand", "graveyard"}
            or not _can_be_special_summoned(target[3])
        ):
            raise DuelRuleError("Mục tiêu không hợp lệ cho Xúc Xắc Triệu Hồi.")
        if _empty_monster_zone(state, player) is None:
            raise DuelRuleError("Không còn ô Quái thú trống để Triệu hồi Đặc biệt.")
        state["pending_decision"] = None
        target_zone = target[1]
        if not _special_summon(state, player, target_id):
            raise DuelRuleError("Không thể Triệu hồi Đặc biệt quái thú đã chọn.")
        summoned = find_card(state, target_id)
        if summoned and summoned[1] == "monster_zone":
            summoned[3]["allow_position_change_on_summon_turn"] = True
        if target_zone == "deck":
            random.shuffle(_cards(state, player, "deck"))
        source = find_card(state, source_id)
        if source and source[1] == "spell_trap_zone":
            move_card(state, source[3]["instance_id"], source[3]["owner"], "graveyard")
        return

    if (
        pending
        and pending.get("type") == "select_deck_card"
        and pending.get("player") == player
        and pending.get("effect_card_id") == "s-the-melody-of-awakening-dragon"
    ):
        source_id = pending.get("source_instance_id")
        eligible_target_ids = pending.get("eligible_target_instance_ids")
        max_count = pending.get("max_count", 2)
        if (
            pending.get("target_mode") != "melody-awakening-dragon-summon"
            or not isinstance(eligible_target_ids, list)
            or not isinstance(instance_ids, list)
            or len(instance_ids) > max_count
            or any(not isinstance(target_id, str) or not target_id for target_id in instance_ids)
            or len(set(instance_ids)) != len(instance_ids)
        ):
            raise DuelRuleError("Lựa chọn quái thú Rồng cho Giai Điệu Đánh Thức Rồng không hợp lệ.")
        if not instance_ids:
            state["pending_decision"] = None
            source = find_card(state, source_id)
            if source and source[1] == "spell_trap_zone":
                move_card(state, source[3]["instance_id"], source[3]["owner"], "graveyard")
            return
        resolved_targets = []
        for target_id in instance_ids:
            target = find_card(state, target_id)
            if (
                target_id not in eligible_target_ids
                or not target
                or target[0] != player
                or target[1] not in {"hand", "deck"}
                or not _is_dragon(target[3])
                or not _can_be_special_summoned(target[3])
            ):
                raise DuelRuleError("Giai Điệu Đánh Thức Rồng chỉ có thể Triệu hồi quái thú Rồng từ tay hoặc Bộ bài.")
            resolved_targets.append((target[1], target[3]["instance_id"]))
        empty_slots = sum(
            card is None for card in _cards(state, player, "monster_zone")
        )
        if empty_slots < len(resolved_targets):
            raise DuelRuleError("Không đủ ô Quái thú trống để Triệu hồi các lá Rồng đã chọn.")
        state["pending_decision"] = None
        pulled_from_deck = False
        for target_zone, target_id in resolved_targets:
            if not _special_summon(state, player, target_id):
                raise DuelRuleError("Không thể Triệu hồi quái thú Rồng đã chọn.")
            summoned = find_card(state, target_id)
            if summoned:
                summoned[3]["cannot_attack_turn"] = state["turn"]
                summoned[3]["cannot_attack_reason"] = "melody-awakening"
            if target_zone == "deck":
                pulled_from_deck = True
        if pulled_from_deck:
            random.shuffle(_cards(state, player, "deck"))
        source = find_card(state, source_id)
        if source and source[1] == "spell_trap_zone":
            move_card(state, source[3]["instance_id"], source[3]["owner"], "graveyard")
        return

    if (
        pending
        and pending.get("type") == "select_deck_card"
        and pending.get("player") == player
        and pending.get("effect_card_id") == MANA_ID
    ):
        eligible_target_ids = pending.get("eligible_target_instance_ids")
        source = find_card(state, pending.get("source_instance_id"))
        if (
            pending.get("target_mode") != "mana-dark-magician-girl-summon"
            or pending.get("min_count") not in {0, 1}
            or pending.get("max_count") != 1
            or not isinstance(eligible_target_ids, list)
            or not eligible_target_ids
            or len(set(eligible_target_ids)) != len(eligible_target_ids)
            or not isinstance(instance_ids, list)
            or len(instance_ids) > 1
            or any(not isinstance(target_id, str) or not target_id for target_id in instance_ids)
            or len(set(instance_ids)) != len(instance_ids)
            or not source
            or source[0] != player
            or source[1] not in {"graveyard", "banished"}
            or source[3].get("card_id") != MANA_ID
        ):
            raise DuelRuleError("Lựa chọn Nữ Phù Thủy Bóng Đêm cho Thần Quan Mana không hợp lệ.")
        if not instance_ids:
            state["pending_decision"] = None
            return
        target = find_card(state, instance_ids[0])
        if (
            instance_ids[0] not in eligible_target_ids
            or not target
            or target[0] != player
            or target[1] not in {"hand", "deck", "graveyard"}
            or target[3].get("card_id") != DARK_MAGICIAN_GIRL_ID
            or target[3].get("category") != "monster"
            or not _can_be_special_summoned(target[3])
            or _empty_monster_zone(state, player) is None
        ):
            raise DuelRuleError("Thần Quan Mana chỉ có thể Triệu hồi Nữ Phù Thủy Bóng Đêm từ tay, Bộ bài hoặc Mộ.")
        target_zone = target[1]
        state["pending_decision"] = None
        if not _special_summon(state, player, target[3]["instance_id"]):
            raise DuelRuleError("Không thể Triệu hồi Nữ Phù Thủy Bóng Đêm đã chọn bằng Thần Quan Mana.")
        summoned = find_card(state, target[3]["instance_id"])
        if summoned:
            summoned[3]["cannot_be_destroyed_by_battle"] = True
        if target_zone == "deck":
            random.shuffle(_cards(state, player, "deck"))
        return

    if (
        pending
        and pending.get("type") == "select_blue_eyes_summon"
        and pending.get("player") == player
    ):
        eligible_target_ids = pending.get("eligible_target_instance_ids")
        source = find_card(state, pending.get("source_instance_id"))
        usage_key = f"{player}:{MAIDEN_ID}"
        min_count = pending.get("min_count")
        if (
            pending.get("effect_card_id") != MAIDEN_ID
            or pending.get("effect_id") not in {"quick_summon", "attack_summon"}
            or pending.get("target_mode") != "hand-deck-grave-blue-eyes"
            or min_count not in {0, 1}
            or pending.get("max_count") != 1
            or not isinstance(eligible_target_ids, list)
            or not eligible_target_ids
            or any(not isinstance(target_id, str) or not target_id for target_id in eligible_target_ids)
            or len(set(eligible_target_ids)) != len(eligible_target_ids)
            or not isinstance(instance_ids, list)
            or len(instance_ids) < min_count
            or len(instance_ids) > 1
            or any(not isinstance(target_id, str) or not target_id for target_id in instance_ids)
            or len(set(instance_ids)) != len(instance_ids)
            or not source
            or source[3].get("card_id") != MAIDEN_ID
            or state.get("effect_uses", {}).get(usage_key) != state["turn"]
        ):
            raise DuelRuleError("Lựa chọn Rồng Trắng Mắt Xanh cho Thiếu Nữ Mắt Xanh không hợp lệ.")
        if not instance_ids:
            state["pending_decision"] = None
            return
        target = find_card(state, instance_ids[0])
        if (
            instance_ids[0] not in eligible_target_ids
            or not target
            or target[0] != player
            or target[1] not in {"hand", "deck", "graveyard"}
            or target[3].get("card_id") != BLUE_EYES_WHITE_DRAGON_ID
            or not _can_be_special_summoned(target[3])
            or _empty_monster_zone(state, player) is None
        ):
            raise DuelRuleError("Thiếu Nữ Mắt Xanh chỉ có thể Triệu hồi một Rồng Trắng Mắt Xanh hợp lệ từ tay, Bộ bài hoặc Mộ.")
        state["pending_decision"] = None
        if not _special_summon(state, player, target[3]["instance_id"]):
            raise DuelRuleError("Không thể Triệu hồi Rồng Trắng Mắt Xanh đã chọn bằng Thiếu Nữ Mắt Xanh.")
        if target[1] == "deck":
            _shuffle(_cards(state, player, "deck"), random.random)
        return

    if (
        pending
        and pending.get("type") == "select_deck_card"
        and pending.get("player") == player
        and pending.get("effect_card_id") == "m-the-white-stone-of-ancients"
    ):
        eligible_target_ids = pending.get("eligible_target_instance_ids")
        source = find_card(state, pending.get("source_instance_id"))
        usage_key = f"{player}:m-the-white-stone-of-ancients"
        if (
            pending.get("target_mode") != "deck-or-hand-blue-eyes-summon"
            or pending.get("min_count") != 0
            or pending.get("max_count") != 1
            or not isinstance(eligible_target_ids, list)
            or not eligible_target_ids
            or len(set(eligible_target_ids)) != len(eligible_target_ids)
            or not isinstance(instance_ids, list)
            or len(instance_ids) > 1
            or any(not isinstance(target_id, str) or not target_id for target_id in instance_ids)
            or len(set(instance_ids)) != len(instance_ids)
            or not source
            or source[0] != player
            or source[1] != "graveyard"
            or source[3].get("card_id") != "m-the-white-stone-of-ancients"
            or state.get("effect_uses", {}).get(usage_key) == state["turn"]
        ):
            raise DuelRuleError("Lựa chọn Rồng Trắng Mắt Xanh cho Bạch Thạch Cổ Đại không hợp lệ.")
        if not instance_ids:
            state["pending_decision"] = None
            return
        target = find_card(state, instance_ids[0])
        if (
            instance_ids[0] not in eligible_target_ids
            or not target
            or target[0] != player
            or target[1] not in {"deck", "hand"}
            or target[3].get("card_id") != "m-blue-eyes-white-dragon"
            or not _can_be_special_summoned(target[3])
            or _empty_monster_zone(state, player) is None
        ):
            raise DuelRuleError("Bạch Thạch Cổ Đại chỉ có thể Triệu hồi Rồng Trắng Mắt Xanh hợp lệ từ Bộ bài hoặc tay.")
        state["pending_decision"] = None
        state.setdefault("effect_uses", {})[usage_key] = state["turn"]
        if not _special_summon(state, player, target[3]["instance_id"]):
            raise DuelRuleError("Không thể Triệu hồi Rồng Trắng Mắt Xanh đã chọn bằng Bạch Thạch Cổ Đại.")
        if target[1] == "deck":
            random.shuffle(_cards(state, player, "deck"))
        return

    if (
        pending
        and pending.get("type") == "select_deck_card"
        and pending.get("player") == player
    ):
        eligible_target_ids = pending.get("eligible_target_instance_ids")
        source = find_card(state, pending.get("source_instance_id"))
        if (
            pending.get("effect_card_id") != "m-magicat"
            or pending.get("target_mode") != "deck-own-spell"
            or pending.get("min_count") != 0
            or pending.get("max_count") != 1
            or not isinstance(eligible_target_ids, list)
            or not eligible_target_ids
            or any(not isinstance(target_id, str) or not target_id for target_id in eligible_target_ids)
            or len(set(eligible_target_ids)) != len(eligible_target_ids)
            or not isinstance(instance_ids, list)
            or len(instance_ids) > 1
            or any(not isinstance(target_id, str) or not target_id for target_id in instance_ids)
            or len(set(instance_ids)) != len(instance_ids)
            or not source
            or source[0] != player
            or source[1] != "graveyard"
            or source[3].get("card_id") != "m-magicat"
        ):
            raise DuelRuleError("Lựa chọn Lá Phép cho Mèo Ma Thuật không hợp lệ.")
        if instance_ids:
            target = find_card(state, instance_ids[0])
            if (
                instance_ids[0] not in eligible_target_ids
                or not target
                or target[0] != player
                or target[1] != "deck"
                or target[3].get("category") != "spell"
            ):
                raise DuelRuleError("Mèo Ma Thuật chỉ có thể thêm Lá Phép từ Bộ bài của bạn.")
        state["pending_decision"] = None
        if instance_ids:
            move_card(state, instance_ids[0], player, "hand")
        return

    if (
        pending
        and pending.get("type") == "select_graveyard_card"
        and pending.get("player") == player
        and pending.get("effect_card_id") == CHAOS_LEVIANEER_ID
    ):
        eligible_target_ids = pending.get("eligible_target_instance_ids")
        source = find_card(state, pending.get("source_instance_id"))
        if (
            pending.get("count") != 1
            or pending.get("target_mode") != "grave-monster"
            or not isinstance(eligible_target_ids, list)
            or not isinstance(instance_ids, list)
            or len(instance_ids) != 1
            or not isinstance(instance_ids[0], str)
            or instance_ids[0] not in eligible_target_ids
            or not source
            or source[0] != player
            or source[1] != "monster_zone"
            or source[3].get("card_id") != CHAOS_LEVIANEER_ID
            or source[3].get("face_down", False)
        ):
            raise DuelRuleError("Lựa chọn quái thú trong Mộ cho Levianeer không hợp lệ.")
        target = find_card(state, instance_ids[0])
        if (
            not target
            or target[0] != player
            or target[1] != "graveyard"
            or target[3].get("category") not in {"monster", "fusion"}
            or not _can_be_special_summoned(target[3])
            or _empty_monster_zone(state, player) is None
        ):
            raise DuelRuleError("Levianeer chỉ có thể Triệu hồi một quái thú hợp lệ từ Mộ.")
        state["pending_decision"] = None
        if not _special_summon(
            state,
            player,
            target[3]["instance_id"],
            position="defense",
            allow_fusion=True,
        ):
            raise DuelRuleError("Không thể Triệu hồi quái thú đã chọn bằng Levianeer.")
        return

    if (
        pending
        and pending.get("type") == "select_graveyard_card"
        and pending.get("player") == player
        and pending.get("effect_card_id") == "m-night-assailant"
    ):
        eligible_target_ids = pending.get("eligible_target_instance_ids")
        source = find_card(state, pending.get("source_instance_id"))
        if (
            pending.get("count") != 1
            or pending.get("target_mode") != "grave-own-any"
            or not isinstance(eligible_target_ids, list)
            or not eligible_target_ids
            or any(not isinstance(target_id, str) or not target_id for target_id in eligible_target_ids)
            or len(set(eligible_target_ids)) != len(eligible_target_ids)
            or not isinstance(instance_ids, list)
            or len(instance_ids) != 1
            or not isinstance(instance_ids[0], str)
            or not instance_ids[0]
            or instance_ids[0] not in eligible_target_ids
            or not source
            or source[0] != player
            or source[1] != "graveyard"
            or source[3].get("card_id") != "m-night-assailant"
        ):
            raise DuelRuleError("Lựa chọn lá bài trong Mộ cho Kẻ Tấn Công Bóng Đêm không hợp lệ.")
        target = find_card(state, instance_ids[0])
        if (
            not target
            or target[0] != player
            or target[1] != "graveyard"
            or target[3]["instance_id"] == source[3]["instance_id"]
        ):
            raise DuelRuleError("Kẻ Tấn Công Bóng Đêm chỉ có thể trả một lá khác từ Mộ của bạn lên tay.")
        state["pending_decision"] = None
        move_card(state, target[3]["instance_id"], player, "hand")
        _engine_check_win_by_exodia(state, player)
        return

    if (
        pending
        and pending.get("type") == "select_graveyard_card"
        and pending.get("player") == player
        and pending.get("effect_card_id") == "t-graverobber"
    ):
        eligible_target_ids = pending.get("eligible_target_instance_ids")
        if (
            pending.get("count") != 1
            or not isinstance(eligible_target_ids, list)
            or not isinstance(instance_ids, list)
            or len(instance_ids) != 1
            or not isinstance(instance_ids[0], str)
            or not instance_ids[0]
        ):
            raise DuelRuleError("Lựa chọn lá bài trong Mộ đối thủ cho Kẻ Trộm Mộ không hợp lệ.")
        source = find_card(state, pending.get("source_instance_id"))
        target = find_card(state, instance_ids[0])
        if (
            not source
            or source[0] != player
            or source[1] != "spell_trap_zone"
            or source[3].get("card_id") != "t-graverobber"
            or source[3].get("face_down", False)
            or not target
            or target[0] != opponent_of(player)
            or target[1] != "graveyard"
            or instance_ids[0] not in eligible_target_ids
        ):
            raise DuelRuleError("Mục tiêu không hợp lệ với hiệu ứng Kẻ Trộm Mộ.")
        state["pending_decision"] = None
        move_card(state, target[3]["instance_id"], player, "hand")
        _move_to_grave(state, source[3]["instance_id"])
        _engine_check_win_by_exodia(state, player)
        return

    if (
        pending
        and pending.get("type") == "select_graveyard_card"
        and pending.get("player") == player
        and pending.get("effect_card_id") == "t-magical-trick-mirror"
    ):
        eligible_target_ids = pending.get("eligible_target_instance_ids")
        if (
            pending.get("count") != 1
            or not isinstance(eligible_target_ids, list)
            or not isinstance(instance_ids, list)
            or len(instance_ids) != 1
            or not isinstance(instance_ids[0], str)
            or not instance_ids[0]
        ):
            raise DuelRuleError("Lựa chọn lá bài Phép cho Cỗ Máy Gương Ma Thuật không hợp lệ.")
        source = find_card(state, pending.get("source_instance_id"))
        target = find_card(state, instance_ids[0])
        if (
            not source
            or source[0] != player
            or source[1] != "spell_trap_zone"
            or source[3].get("card_id") != "t-magical-trick-mirror"
            or source[3].get("face_down", False)
            or not target
            or target[0] != opponent_of(player)
            or target[1] != "graveyard"
            or target[3].get("category") != "spell"
            or instance_ids[0] not in eligible_target_ids
        ):
            raise DuelRuleError("Mục tiêu không hợp lệ với hiệu ứng Cỗ Máy Gương Ma Thuật.")
        state["pending_decision"] = None
        _execute_magical_trick_mirror_spell(
            state,
            player,
            source[3]["instance_id"],
            target[3]["instance_id"],
            _get_mirror_registry(),
        )
        _engine_check_win_by_exodia(state, player)
        return

    if (
        pending
        and pending.get("type") == "select_graveyard_card"
        and pending.get("player") == player
        and pending.get("effect_card_id") == "s-soul-release"
    ):
        eligible_target_ids = pending.get("eligible_target_instance_ids")
        max_count = int(pending.get("max_count") or 5)
        source = find_card(state, pending.get("source_instance_id"))
        if (
            pending.get("target_mode") != "grave-any"
            or not isinstance(eligible_target_ids, list)
            or not eligible_target_ids
            or not isinstance(instance_ids, list)
            or not (1 <= len(instance_ids) <= min(5, max_count))
            or any(not isinstance(tid, str) or not tid for tid in instance_ids)
            or len(set(instance_ids)) != len(instance_ids)
            or any(tid not in eligible_target_ids for tid in instance_ids)
            or not source
            or source[0] != player
            or source[1] != "spell_trap_zone"
            or source[3].get("card_id") != "s-soul-release"
            or source[3].get("face_down", False)
        ):
            raise DuelRuleError("Lựa chọn lá bài trong Mộ cho Giải Thoát Linh Hồn không hợp lệ.")
        own_count = 0
        opponent_count = 0
        for tid in instance_ids:
            target = find_card(state, tid)
            if not target or target[1] != "graveyard":
                raise DuelRuleError("Giải Thoát Linh Hồn chỉ có thể loại bỏ lá bài trong Mộ.")
        state["pending_decision"] = None
        for tid in instance_ids:
            target = find_card(state, tid)
            if not target or target[1] != "graveyard":
                continue
            owner = target[0]
            move_card(state, tid, owner, "banished")
            if owner == player:
                own_count += 1
            else:
                opponent_count += 1
        if own_count:
            change_life_points(state, player, own_count * 500)
        if opponent_count and not state.get("over"):
            change_life_points(
                state, opponent_of(player), -(opponent_count * 500)
            )
        _move_to_grave(state, source[3]["instance_id"])
        return

    if (
        pending
        and pending.get("type") == "select_graveyard_card"
        and pending.get("player") == player
    ):
        effect_card_id = pending.get("effect_card_id")
        rule = SPELL_RECOVERY_RULES.get(effect_card_id)
        eligible_target_ids = pending.get("eligible_target_instance_ids")
        if (
            not rule
            or pending.get("count") != 1
            or not isinstance(eligible_target_ids, list)
            or not isinstance(instance_ids, list)
            or len(instance_ids) != 1
            or not isinstance(instance_ids[0], str)
            or not instance_ids[0]
        ):
            raise DuelRuleError("Lựa chọn lá bài trong Mộ không hợp lệ.")
        source = find_card(state, pending.get("source_instance_id"))
        target = find_card(state, instance_ids[0])
        if (
            not source
            or source[0] != player
            or source[1] != "spell_trap_zone"
            or source[3].get("category") != "spell"
            or source[3].get("card_id") != effect_card_id
            or source[3].get("face_down", False)
            or not target
            or target[0] != player
            or target[1] != "graveyard"
            or instance_ids[0] not in eligible_target_ids
            or (
                rule["target_category"]
                and target[3].get("category") != rule["target_category"]
            )
        ):
            raise DuelRuleError("Mục tiêu không hợp lệ với hiệu ứng thu hồi.")
        state["pending_decision"] = None
        move_card(state, target[3]["instance_id"], player, "hand")
        _move_to_grave(state, source[3]["instance_id"])
        return

    if (
        pending
        and pending.get("type") == "select_field_cards"
        and pending.get("player") == player
        and pending.get("effect_card_id") == "s-cost-down"
        and pending.get("target_mode") == "hand-monster"
    ):
        source = find_card(state, pending.get("source_instance_id"))
        if (
            not isinstance(instance_ids, list)
            or len(instance_ids) != 1
            or not isinstance(instance_ids[0], str)
            or not instance_ids[0]
            or not source
            or source[0] != player
            or source[1] != "spell_trap_zone"
            or source[3].get("card_id") != "s-cost-down"
            or source[3].get("face_down", False)
        ):
            raise DuelRuleError("Lựa chọn quái thú cho Giáng Cấp không hợp lệ.")
        target = find_card(state, instance_ids[0])
        if (
            not target
            or target[0] != player
            or target[1] != "hand"
            or target[3].get("category") != "monster"
            or _level(target[3]) <= 0
        ):
            raise DuelRuleError("Phải chọn 1 quái thú trên tay bạn.")
        target[3]["level"] = max(1, _level(target[3]) - 2)
        state["pending_decision"] = None
        _move_to_grave(state, source[3]["instance_id"])
        return

    if (
        pending
        and pending.get("type") == "select_field_cards"
        and pending.get("player") == player
        and pending.get("effect_card_id") == "s-magical-dimension"
        and pending.get("selection_stage") == "summon"
    ):
        source = find_card(state, pending.get("source_instance_id"))
        if (
            not isinstance(instance_ids, list)
            or len(instance_ids) != 1
            or not isinstance(instance_ids[0], str)
            or not instance_ids[0]
            or not source
            or source[0] != player
            or source[1] != "spell_trap_zone"
            or source[3].get("card_id") != "s-magical-dimension"
            or source[3].get("face_down", False)
        ):
            raise DuelRuleError("Lựa chọn Phù thủy cho Quan Tài Của Phù Thủy không hợp lệ.")
        target = find_card(state, instance_ids[0])
        slot = _empty_monster_zone(state, player)
        if (
            not target
            or target[0] != player
            or target[1] != "hand"
            or target[3].get("category") not in {"monster", "fusion"}
            or not _is_spellcaster(target[3])
            or not _can_be_special_summoned(target[3])
            or slot is None
        ):
            raise DuelRuleError("Chỉ có thể Triệu hồi Đặc biệt một Phù thủy hợp lệ từ tay.")
        summoned = move_card(
            state,
            instance_ids[0],
            player,
            "monster_zone",
            destination_index=slot,
        )
        summoned["face_down"] = False
        summoned["position"] = "attack"
        summoned["summon_method"] = "special"
        summoned["summoned_turn"] = state["turn"]
        resolve_monster_summon_effects(
            state, player, summoned["instance_id"], "special"
        )
        state["pending_decision"] = {
            "type": "select_field_cards",
            "player": player,
            "source_instance_id": source[3]["instance_id"],
            "effect_card_id": "s-magical-dimension",
            "selection_stage": "destroy",
            "min_count": 0,
            "max_count": 1,
            "target_mode": "field-opponent-monster",
        }
        return

    if (
        not pending
        or pending.get("type") != "select_field_cards"
        or pending.get("player") != player
    ):
        raise DuelRuleError("Không có lựa chọn mục tiêu trên sân đang chờ.")
    effect_card_id = pending.get("effect_card_id")
    if effect_card_id == CHAOS_LEVIANEER_ID:
        eligible_target_ids = pending.get("eligible_target_instance_ids")
        source = find_card(state, pending.get("source_instance_id"))
        if (
            pending.get("target_mode") != "field-card-any"
            or pending.get("min_count") != 0
            or pending.get("max_count") != 2
            or not isinstance(eligible_target_ids, list)
            or len(set(eligible_target_ids)) != len(eligible_target_ids)
            or not isinstance(instance_ids, list)
            or len(instance_ids) > 2
            or any(not isinstance(instance_id, str) or not instance_id for instance_id in instance_ids)
            or len(set(instance_ids)) != len(instance_ids)
            or any(instance_id not in eligible_target_ids for instance_id in instance_ids)
            or not source
            or source[0] != player
            or source[1] != "monster_zone"
            or source[3].get("card_id") != CHAOS_LEVIANEER_ID
            or source[3].get("face_down", False)
        ):
            raise DuelRuleError("Lựa chọn lá trên sân cho Levianeer không hợp lệ.")
        for instance_id in instance_ids:
            target = find_card(state, instance_id)
            if (
                not target
                or target[1] not in {"monster_zone", "spell_trap_zone"}
                or target[3].get("category") not in {"monster", "fusion", "spell", "trap"}
            ):
                raise DuelRuleError("Levianeer chỉ có thể phá hủy lá đang trên sân.")
        state["pending_decision"] = None

        def apply_levianeer_selection(target_state: dict[str, Any]) -> None:
            for instance_id in instance_ids:
                if effect_card_id == "s-thousand-knives":
                    tk_target = find_card(target_state, instance_id)
                    if tk_target and tk_target[1] == "monster_zone":
                        tk_seq = int(target_state.get("thousand_knives_seq") or 0) + 1
                        target_state["thousand_knives_seq"] = tk_seq
                        tk_events = target_state.setdefault(
                            "last_thousand_knives_events", []
                        )
                        tk_events.append(
                            {
                                "seq": tk_seq,
                                "player": player,
                                "source_instance_id": pending.get("source_instance_id"),
                                "target_player": tk_target[0],
                                "target_zone_index": tk_target[2],
                                "target_instance_id": instance_id,
                                "destroyed_card": deepcopy(tk_target[3]),
                            }
                        )
                        if len(tk_events) > 8:
                            del tk_events[:-8]
                destroy_card(target_state, instance_id, by_player=player)

        try_negate_opponent_effect_with_lacooda(
            state,
            player,
            apply_levianeer_selection,
            target_instance_ids=instance_ids,
            source_card_id=CHAOS_LEVIANEER_ID,
            source_instance_id=pending.get("source_instance_id"),
        )
        return
    rule = FIELD_SELECTION_RULES.get(effect_card_id)
    if effect_card_id == "s-dicephoon":
        if pending.get("target_mode") == "field-opponent-monster":
            rule = {
                "min_count": 1,
                "max_count": 2,
                "zones": frozenset({"monster_zone"}),
                "categories": frozenset({"monster", "fusion"}),
                "target_owner": "opponent",
                "operation": "destroy",
                "source_zones": frozenset({"spell_trap_zone"}),
            }
        else:
            rule = {
                "min_count": 1,
                "max_count": 1,
                "zones": frozenset({"spell_trap_zone"}),
                "categories": frozenset({"spell", "trap"}),
                "target_owner": "opponent",
                "operation": "destroy",
                "source_zones": frozenset({"spell_trap_zone"}),
            }
    if effect_card_id == "s-dangerous-machine-type-6":
        if pending.get("target_mode") == "field-opponent-monster":
            rule = {
                "min_count": 1,
                "max_count": 1,
                "zones": frozenset({"monster_zone"}),
                "categories": frozenset({"monster", "fusion"}),
                "target_owner": "opponent",
                "operation": "destroy",
                "source_zones": frozenset({"spell_trap_zone"}),
            }
        else:
            rule = {
                "min_count": 1,
                "max_count": 1,
                "zones": frozenset({"spell_trap_zone", "field_zone"}),
                "categories": frozenset({"spell", "trap"}),
                "target_owner": "opponent",
                "operation": "destroy",
                "source_zones": frozenset({"spell_trap_zone"}),
            }
    if not rule:
        raise DuelRuleError("Hiệu ứng lựa chọn trên sân không được hỗ trợ.")
    if (
        not isinstance(instance_ids, list)
        or not rule["min_count"] <= len(instance_ids) <= rule["max_count"]
        or len(instance_ids) > pending.get("max_count", rule["max_count"])
        or len(instance_ids) < pending.get("min_count", rule["min_count"])
        or any(not isinstance(instance_id, str) or not instance_id for instance_id in instance_ids)
        or len(set(instance_ids)) != len(instance_ids)
    ):
        raise DuelRuleError("Số lượng mục tiêu trên sân không hợp lệ.")
    source = find_card(state, pending.get("source_instance_id"))
    allowed_source_zones = set(rule.get("source_zones", frozenset({"monster_zone"})))
    if (
        not source
        or source[0] != player
        or source[1] not in allowed_source_zones
        or source[3].get("card_id") != effect_card_id
        or source[3].get("face_down", False)
    ):
        raise DuelRuleError("Lá bài kích hoạt hiệu ứng không còn ngửa trên sân.")
    eligible_ids = pending.get("eligible_target_instance_ids")
    if isinstance(eligible_ids, list) and (
        len(set(eligible_ids)) != len(eligible_ids)
        or any(instance_id not in eligible_ids for instance_id in instance_ids)
    ):
        raise DuelRuleError("Mục tiêu không hợp lệ với hiệu ứng của lá bài.")
    targets = []
    for instance_id in instance_ids:
        target = find_card(state, instance_id)
        if (
            not target
            or instance_id == source[3]["instance_id"]
            or target[1] not in rule["zones"]
            or (
                target[3].get("category") not in rule["categories"]
                and not (
                    target[1] == "spell_trap_zone"
                    and _is_union_equipped_spell(target[3])
                    and bool(rule["categories"] & {"spell", "trap"})
                )
            )
            or (
                rule.get("face_up")
                and target[3].get("face_down", False)
            )
            or (
                rule.get("target_owner") == "opponent"
                and (
                    (
                        target[1] == "spell_trap_zone"
                        and bool(rule["categories"] & {"spell", "trap"})
                        and (
                            (target[0] == opponent_of(player) and is_own_nibelungs_ring(target[3], player))
                            or (target[0] == player and not is_enemy_nibelungs_ring(target[3], player))
                        )
                    )
                    or (
                        not (target[1] == "spell_trap_zone" and bool(rule["categories"] & {"spell", "trap"}))
                        and target[0] != opponent_of(player)
                    )
                )
            )
        ):
            raise DuelRuleError("Mục tiêu không hợp lệ với hiệu ứng của lá bài.")
        targets.append(instance_id)

    state["pending_decision"] = None

    def apply_field_selection(target_state: dict[str, Any]) -> None:
        for instance_id in targets:
            if rule["operation"] == "destroy":
                if effect_card_id == "m-night-assailant":
                    target_card = find_card(target_state, instance_id)
                    if target_card:
                        target_card[3]["face_down"] = False
                if effect_card_id == "m-odd-eyes-advance-dragon":
                    destroyed_target = find_card(target_state, instance_id)
                    damage = (
                        current_stats(target_state, instance_id)["atk"]
                        if destroyed_target
                        else 0
                    )
                else:
                    damage = 0
                if effect_card_id == "s-thousand-knives":
                    tk_target = find_card(target_state, instance_id)
                    if tk_target and tk_target[1] == "monster_zone":
                        tk_seq = int(target_state.get("thousand_knives_seq") or 0) + 1
                        target_state["thousand_knives_seq"] = tk_seq
                        tk_events = target_state.setdefault(
                            "last_thousand_knives_events", []
                        )
                        tk_events.append(
                            {
                                "seq": tk_seq,
                                "player": player,
                                "source_instance_id": pending.get("source_instance_id"),
                                "target_player": tk_target[0],
                                "target_zone_index": tk_target[2],
                                "target_instance_id": instance_id,
                                "destroyed_card": deepcopy(tk_target[3]),
                            }
                        )
                        if len(tk_events) > 8:
                            del tk_events[:-8]
                destroy_card(target_state, instance_id, by_player=player)
                if damage:
                    change_life_points(target_state, opponent_of(player), -damage)
            elif rule["operation"] == "send_to_grave_and_heal":
                target_card = find_card(target_state, instance_id)
                if target_card:
                    target_card[3]["face_down"] = False
                    _move_to_grave(target_state, instance_id)
            elif rule["operation"] == "destroy_and_mill":
                destroyed = destroy_card(target_state, instance_id, by_player=player)
                if destroyed:
                    _mill_top_cards(target_state, opponent_of(player), 3)
            elif rule["operation"] == "banish":
                _resolve_caius_target(target_state, player, instance_id)
            elif rule["operation"] == "return_to_hand":
                _return_monster_to_owner(target_state, instance_id, by_player=player)
            elif rule["operation"] == "negate_effects":
                target = find_card(target_state, instance_id)
                if target:
                    target[3]["monster_effects_negated"] = True
                    if (
                        target[3].get("card_id")
                        == "m-blue-eyes-alternative-white-dragon"
                    ):
                        target[3].pop("name_alias", None)
                    target_state.setdefault("effect_uses", {})[
                        f"{player}:m-blue-eyes-solid-dragon:summon-negate"
                    ] = target_state["turn"]
                    neg_seq = int(target_state.get("solid_dragon_negate_seq") or 0) + 1
                    target_state["solid_dragon_negate_seq"] = neg_seq
                    neg_events = target_state.setdefault("last_solid_dragon_negate_events", [])
                    neg_events.append(
                        {
                            "seq": neg_seq,
                            "player": player,
                            "source_instance_id": pending.get("source_instance_id"),
                            "target_player": target[0],
                            "target_instance_id": instance_id,
                            "target_zone_index": target[2],
                        }
                    )
                    if len(neg_events) > 10:
                        del neg_events[:-10]
        if rule["operation"] == "send_to_grave_and_heal" and targets:
            change_life_points(target_state, player, len(targets) * 1000)

    try_negate_opponent_effect_with_lacooda(
        state,
        player,
        apply_field_selection,
        target_instance_ids=targets,
        source_card_id=effect_card_id,
        source_instance_id=pending.get("source_instance_id"),
    )
    if effect_card_id in {
        "s-magical-dimension",
        "s-twin-twisters",
        "s-dicephoon",
        "s-emergency-provisions",
        "s-thousand-knives",
    }:
        _move_to_grave(state, source[3]["instance_id"])


def _resolve_caius_target(
    state: dict[str, Any], player: str, target_instance_id: str
) -> None:
    target = find_card(state, target_instance_id)
    if not target:
        return
    if is_protected_from_harmful_effect(
        state,
        target_instance_id,
        by_player=player,
        consume_replacement=True,
    ):
        return
    category = target[3].get("category")
    attribute = target[3].get("attribute")
    target[3]["face_down"] = False
    move_card(state, target_instance_id, target[0], "banished")
    if category in {"monster", "fusion"} and attribute == "DARK":
        change_life_points(state, opponent_of(player), -1000)


def _return_monster_to_owner(
    state: dict[str, Any], instance_id: str, *, by_player: str | None = None
) -> None:
    target = find_card(state, instance_id)
    if (
        not target
        or target[1] != "monster_zone"
        or target[3].get("category") not in {"monster", "fusion"}
    ):
        return
    if is_protected_from_harmful_effect(
        state,
        instance_id,
        by_player=by_player,
        consume_replacement=True,
    ):
        return
    destination_zone = (
        "extra_deck" if target[3].get("category") == "fusion" else "hand"
    )
    move_card(state, instance_id, target[3]["owner"], destination_zone)


def resolve_spell_counter_triggers(
    state: dict[str, Any],
    spell_player: str,
    spell_card_id: str,
    spell_source_id: str | None = None,
    eligible_instance_ids: list[str] | set[str] | tuple[str, ...] | None = None,
) -> None:
    """Increment Spell Counters on Skilled White/Dark Magicians after a Spell resolves."""
    if state.get("over"):
        return
    eligible_set = set(eligible_instance_ids) if eligible_instance_ids is not None else None
    candidates: list[tuple[int, int, int, str, dict[str, Any]]] = []
    for side in ("player", "ai"):
        for zone_index, card in enumerate(_cards(state, side, "monster_zone")):
            if not card:
                continue
            card_id = card.get("card_id")
            if (
                card_id not in SKILLED_MAGICIAN_TARGETS
                or card.get("face_down", False)
                or (eligible_set is not None and card["instance_id"] not in eligible_set)
                or monster_effects_are_negated(state, card["instance_id"])
            ):
                continue
            candidates.append(
                (
                    int(card.get("summon_seq") or 0),
                    0 if side == spell_player else 1,
                    zone_index,
                    side,
                    card,
                )
            )
    candidates.sort(key=lambda item: (item[0], item[1], item[2]))

    for _summon_seq, _side_order, _orig_idx, side, candidate in candidates:
        if state.get("over"):
            break
        found_magician = find_card(state, candidate["instance_id"])
        if (
            not found_magician
            or found_magician[0] != side
            or found_magician[1] != "monster_zone"
            or found_magician[3].get("face_down", False)
            or monster_effects_are_negated(state, found_magician[3]["instance_id"])
        ):
            continue
        magician = found_magician[3]
        zone_index = found_magician[2]
        magician_id = magician["instance_id"]
        magician_card_id = magician["card_id"]
        next_count = min(3, int(magician.get("spell_counters") or 0) + 1)
        magician["spell_counters"] = next_count

        seq = int(state.get("spell_counter_seq") or 0) + 1
        state["spell_counter_seq"] = seq
        event: dict[str, Any] = {
            "seq": seq,
            "player": side,
            "source_instance_id": magician_id,
            "card_id": magician_card_id,
            "zone_index": zone_index,
            "count": next_count,
            "triggered_summon": False,
        }

        target_card_id = SKILLED_MAGICIAN_TARGETS[magician_card_id]
        if next_count >= 3:
            chosen_zone: str | None = None
            chosen_target: dict[str, Any] | None = None
            for search_zone in ("graveyard", "deck", "hand"):
                for item in reversed(_cards(state, side, search_zone)) if search_zone == "graveyard" else _cards(state, side, search_zone):
                    if (
                        item
                        and item.get("card_id") == target_card_id
                        and item.get("category") == "monster"
                        and _can_be_special_summoned(item)
                    ):
                        chosen_zone = search_zone
                        chosen_target = item
                        break
                if chosen_target:
                    break

            if chosen_target and chosen_zone:
                predicted_slot = _empty_monster_zone(
                    state, side, freed_indexes={zone_index}
                )
                if predicted_slot is not None:
                    pre_tribute_stats = current_stats(state, magician_id)
                    move_card(state, magician_id, side, "graveyard")
                    summon_ok = _special_summon(
                        state,
                        side,
                        chosen_target["instance_id"],
                        position="attack",
                    )
                    if chosen_zone == "deck":
                        random.shuffle(_cards(state, side, "deck"))
                    summoned_loc = find_card(state, chosen_target["instance_id"])
                    if summon_ok or (
                        any(
                            entry.get("target_instance_id")
                            == chosen_target["instance_id"]
                            for entry in state.get("last_slifer_triggers", [])
                        )
                    ):
                        event.update(
                            {
                                "triggered_summon": True,
                                "pre_tribute_atk": pre_tribute_stats["atk"],
                                "pre_tribute_def": pre_tribute_stats["def"],
                                "summoned_instance_id": chosen_target["instance_id"],
                                "summoned_card_id": target_card_id,
                                "summoned_from_zone": chosen_zone,
                                "summoned_zone_index": (
                                    summoned_loc[2]
                                    if summoned_loc and summoned_loc[1] == "monster_zone"
                                    else predicted_slot
                                ),
                                "summoned_card": deepcopy(
                                    summoned_loc[3] if summoned_loc else chosen_target
                                ),
                            }
                        )

        events = state.setdefault("last_spell_counter_events", [])
        events.append(event)
        if len(events) > 16:
            del events[:-16]


def check_win_by_exodia(state: dict[str, Any], player: str) -> bool:
    """Expose the engine's Exodia check for effect/API callers."""
    return _engine_check_win_by_exodia(state, player)
