"""Heuristic AI turn policy for server-side duels."""

from __future__ import annotations

from copy import deepcopy
from itertools import combinations
from typing import Any, Mapping

from .duel_effects import (
    CLONING_TRAP_ID,
    EQUIP_SPELL_IDS,
    QUICK_SPELL_IDS,
    SPELL_RECOVERY_RULES,
    TRAP_HOLE_ID,
    _can_be_special_summoned,
    _special_summon,
    activate_ready_solemn_wishes,
    apply_draw_triggers,
    can_change_battle_position,
    can_declare_attack,
    complete_pending_card_selection,
    complete_pending_discard,
    monster_effects_are_negated,
    resolve_end_phase_effects,
    resolve_standby_effects,
)
from .duel_engine import (
    CRUSH_CARD_VIRUS_GY_LOCK,
    DuelRuleError,
    NIBELUNGS_RING_ID,
    can_direct_attack_through_nibelungs_ring,
    current_stats,
    draw_cards,
    expire_effects,
    find_card,
    has_duplicate_spell_trap_on_field,
    is_enemy_nibelungs_ring,
    is_equipped_with_nibelungs_ring,
    is_own_nibelungs_ring,
    move_card,
    opponent_of,
    trap_effect_is_negated,
)

MAIN_PHASES = frozenset({"main1", "main2"})
GOD_CARD_IDS = frozenset(
    {
        "m-slifer-the-sky-dragon",
        "m-obelisk-the-tormentor",
        "m-the-winged-dragon-of-ra",
    }
)
HORAKHTY_ID = "m-the-creator-god-of-light-horakhty"
VALKYRION_ID = "m-valkyrion-the-magna-warrior"
OPPONENT_CHAIN_RESPONSE_CARD_IDS = frozenset(
    {
        "t-trap-jammer",
        "t-seven-tools-of-the-bandit",
        "t-solemn-judgment",
        "t-dark-bribe",
        "t-magic-jammer",
        "t-heavy-storm-duster",
        "s-mystical-space-typhoon",
        "m-kuriboh",
        "m-electromagnetic-turtle",
        "m-blue-eyes-solid-dragon",
    }
)


def filter_chain_response_options_for_player(
    state: Mapping[str, Any],
    player: str,
    options: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Keep only valid counter/interrupt responses once the opponent has added a Chain link."""
    links = state.get("chain", {}).get("links") or []
    opponent = opponent_of(player)
    if not any(link.get("player") == opponent for link in links):
        return list(options)
    return [
        option
        for option in options
        if option.get("card_id") in OPPONENT_CHAIN_RESPONSE_CARD_IDS
    ]
BLACK_LUSTER_SOLDIER_ID = "m-black-luster-soldier-envoy-of-the-beginning"
CHAOS_EMPEROR_ID = "m-chaos-emperor-dragon-envoy-of-the-end"
CHAOS_LEVIANEER_ID = "m-chaos-dragon-levianeer"
VALKYRION_MATERIAL_IDS = (
    "m-alpha-the-magnet-warrior",
    "m-beta-the-magnet-warrior",
    "m-gamma-the-magnet-warrior",
)


class DuelAIMixin:
    """AI policy methods mixed into the duel action engine."""

    @staticmethod
    def _ai_should_yield_step(state: Mapping[str, Any]) -> bool:
        pending_turn = state.get("_pending_ai_turn")
        return isinstance(pending_turn, dict) and bool(pending_turn.get("step_mode"))

    # Bắt đầu lượt AI: rút bài, xử lý Standby và khởi động Main Phase.
    def _run_ai_turn(self, state: dict[str, Any]) -> None:
        if state.get("mode", "ai") == "pvp":
            next_player = opponent_of(state["turn_player"])
            state.pop("_ai_turn_stages", None)
            state.pop("_pending_ai_turn", None)
            state.pop("_step_ai_requested", None)
            state["turn"] += 1
            state["turn_player"] = next_player
            state["phase"] = "draw"
            state["drawn_this_turn"] = False
            state["normal_summon_used"][next_player] = False
            state["attacked"][next_player] = []
            activate_ready_solemn_wishes(state, next_player)
            return
        step_mode = bool(state.pop("_step_ai_requested", False))
        state.setdefault("_ai_turn_stages", [])
        state["turn"] += 1
        state["turn_player"] = "ai"
        state["phase"] = "draw"
        state["drawn_this_turn"] = False
        state["normal_summon_used"]["ai"] = False
        state["attacked"]["ai"] = []
        if not state.get("over"):
            self._draw_ai_turn_card(state)
        if step_mode and not state.get("over"):
            state["_pending_ai_turn"] = {
                "stage": "standby",
                "used_copy_effect_sources": [],
                "step_mode": True,
            }
            return
        if not state.get("over"):
            state["phase"] = "standby"
            before_standby = self._ai_stage_snapshot(state)
            resolve_standby_effects(state, "ai")
            if self._ai_stage_state_changed(before_standby, state):
                self._record_ai_turn_stage(state, "effect")
        if not state.get("over"):
            state["phase"] = "main1"
            state["_pending_ai_turn"] = {
                "stage": "main",
                "used_copy_effect_sources": [],
            }
            self._resume_ai_main_phase(state)

    # Tiếp tục lượt đang tạm dừng sau khi Chain hoặc lựa chọn được xử lý.
    def _resume_ai_main_phase(self, state: dict[str, Any]) -> None:
        if state.get("over"):
            state.pop("_pending_ai_turn", None)
            return
        if (
            state.get("pending_decision")
            or state.get("chain", {}).get("status") != "closed"
        ):
            return
        pending_turn = state.get("_pending_ai_turn")
        if not isinstance(pending_turn, dict):
            return
        step_mode = self._ai_should_yield_step(state)
        if pending_turn.get("stage") == "standby":
            state["phase"] = "standby"
            before_standby = self._ai_stage_snapshot(state)
            resolve_standby_effects(state, "ai")
            standby_changed = self._ai_stage_state_changed(before_standby, state)
            if standby_changed:
                self._record_ai_turn_stage(state, "effect")
            if state.get("over"):
                state.pop("_pending_ai_turn", None)
                return
            pending_turn["stage"] = "main"
            state["phase"] = "main1"
            if step_mode and standby_changed:
                return
        if pending_turn.get("stage", "main") == "main":
            state["phase"] = "main1"
            for _ in range(32):
                if state.get("over") or state.get("pending_decision"):
                    break
                if state.get("chain", {}).get("status") != "closed":
                    return
                if self._ai_use_copied_monster_effects(state):
                    self._record_ai_turn_stage(state, "effect")
                    return
                if state.get("pending_decision") or state.get("chain", {}).get("status") != "closed":
                    return
                if self._ai_activate_best_main_spell(state):
                    self._record_ai_turn_stage_if_needed(state, "spell")
                    if step_mode or state.get("pending_decision") or state.get("chain", {}).get("status") != "closed":
                        return
                    continue
                before_union_effect = self._ai_stage_snapshot(state)
                self._ai_use_union_monsters(state)
                if self._ai_stage_state_changed(before_union_effect, state):
                    self._resolve_ai_summon_triggers(state, "effect")
                    if step_mode or state.get("pending_decision") or state.get("chain", {}).get("status") != "closed":
                        return
                    continue
                if self._ai_summon_tricky(state):
                    self._resolve_ai_summon_triggers(state, "summon")
                    if step_mode or state.get("pending_decision") or state.get("chain", {}).get("status") != "closed":
                        return
                    continue
                before_card_action = self._ai_stage_snapshot(state)
                self._set_ai_card(state)
                if self._ai_stage_state_changed(before_card_action, state):
                    self._resolve_ai_summon_triggers(
                        state,
                        self._ai_card_action_stage_type(before_card_action, state),
                    )
                    if step_mode or state.get("pending_decision") or state.get("chain", {}).get("status") != "closed":
                        return
                    continue
                if self._ai_use_chaos_monster_effects(state):
                    self._record_ai_turn_stage_if_needed(state, "effect")
                    if step_mode or state.get("pending_decision") or state.get("chain", {}).get("status") != "closed":
                        return
                    continue
                if self._ai_adjust_battle_positions(state):
                    if step_mode or state.get("pending_decision") or state.get("chain", {}).get("status") != "closed":
                        return
                    continue
                break

            pending_turn = state.get("_pending_ai_turn")
            if not isinstance(pending_turn, dict):
                return
            pending_turn["stage"] = "battle"

        if pending_turn.get("stage") == "battle" and state.get("phase") != "main2":
            state["phase"] = "battle"
            did_attack = self._ai_battle_phase(state, single_step=step_mode)
            if (
                state.get("pending_decision")
                or state.get("chain", {}).get("status") != "closed"
                or state.get("pending_battle")
                or state.get("phase") != "battle"
            ):
                return
            if step_mode and did_attack and not state.get("over"):
                return
            if not state.get("over"):
                state["phase"] = "main2"
                pending_turn["stage"] = "main2"
        if pending_turn.get("stage") == "main2" and not state.get("over"):
            state["phase"] = "main2"
            for _ in range(16):
                if state.get("over") or state.get("pending_decision"):
                    break
                if state.get("chain", {}).get("status") != "closed":
                    return
                if self._ai_activate_best_main_spell(state):
                    self._record_ai_turn_stage_if_needed(state, "effect")
                    if step_mode or state.get("pending_decision") or state.get("chain", {}).get("status") != "closed":
                        return
                    continue
                before_set = self._ai_stage_snapshot(state)
                self._set_ai_card(state)
                if self._ai_stage_state_changed(before_set, state):
                    self._resolve_ai_summon_triggers(
                        state,
                        self._ai_card_action_stage_type(before_set, state),
                    )
                    if step_mode or state.get("pending_decision") or state.get("chain", {}).get("status") != "closed":
                        return
                    continue
                break
        if state.get("phase") == "main2" and state.get("_ai_turn_stages") is not None:
            self._record_ai_turn_stage_if_needed(state, "phase")
        self._finish_ai_turn(state)

    @staticmethod
    def _fast_copy_card(card: Mapping[str, Any] | None) -> dict[str, Any] | None:
        if card is None:
            return None
        return dict(card)

    @classmethod
    # Tạo bản sao trạng thái nhanh để lưu bước đi, bỏ qua danh sách bước đã lưu và tránh deepcopy trường tĩnh.
    def _ai_stage_snapshot(cls, state: Mapping[str, Any]) -> dict[str, Any]:
        snapshot: dict[str, Any] = {}
        for key, value in state.items():
            if key == "_ai_turn_stages":
                continue
            if key == "players" and isinstance(value, Mapping):
                players_copy: dict[str, Any] = {}
                for side, zones in value.items():
                    if not isinstance(zones, Mapping):
                        players_copy[side] = deepcopy(zones)
                        continue
                    zones_copy: dict[str, Any] = {}
                    for zkey, zval in zones.items():
                        if zkey in {
                            "hand",
                            "deck",
                            "extra_deck",
                            "graveyard",
                            "banished",
                            "monster_zone",
                            "spell_trap_zone",
                            "field_zone",
                        } and isinstance(zval, list):
                            zones_copy[zkey] = [cls._fast_copy_card(c) for c in zval]
                        else:
                            zones_copy[zkey] = deepcopy(zval)
                    players_copy[side] = zones_copy
                snapshot[key] = players_copy
            else:
                snapshot[key] = deepcopy(value)
        return snapshot

    @staticmethod
    # Kiểm tra trạng thái trận có thay đổi, không tính thay đổi danh sách bước và không deepcopy.
    def _ai_stage_state_changed(before: Mapping[str, Any], after: Mapping[str, Any]) -> bool:
        for key, value in after.items():
            if key == "_ai_turn_stages":
                continue
            if key not in before or before[key] != value:
                return True
        for key in before:
            if key != "_ai_turn_stages" and key not in after:
                return True
        return False

    @staticmethod
    # Phân loại hành động AI vừa làm để giao diện hiển thị đúng animation.
    def _ai_card_action_stage_type(
        before: Mapping[str, Any],
        after: Mapping[str, Any],
    ) -> str:
        before_players = before["players"]["ai"]
        after_players = after["players"]["ai"]
        before_monsters = {
            card["instance_id"]
            for card in before_players["monster_zone"]
            if card
        }
        if any(
            card and card["instance_id"] not in before_monsters
            for card in after_players["monster_zone"]
        ):
            return "summon"
        before_backrow = {
            card["instance_id"]
            for card in before_players["spell_trap_zone"]
            if card
        }
        if any(
            card and card["instance_id"] not in before_backrow
            for card in after_players["spell_trap_zone"]
        ):
            return "set"
        return "effect"

    @staticmethod
    def _has_pending_trap_hole_trigger(state: Mapping[str, Any]) -> bool:
        return any(
            trigger.get("card_id") in {TRAP_HOLE_ID, CLONING_TRAP_ID}
            for trigger in state.get("pending_card_triggers", [])
        )

    def _record_ai_turn_stage_if_needed(
        self, state: dict[str, Any], stage_type: str
    ) -> None:
        stages = state.get("_ai_turn_stages")
        if stages and not self._ai_stage_state_changed(stages[-1].get("state", {}), state):
            return
        self._record_ai_turn_stage(state, stage_type)

    def _resolve_ai_summon_triggers(
        self, state: dict[str, Any], summon_stage_type: str
    ) -> None:
        if self._has_pending_trap_hole_trigger(state):
            self._record_ai_turn_stage(state, summon_stage_type)
            self._resolve_pending_card_triggers(state)
            return
        self._resolve_pending_card_triggers(state)
        self._record_ai_turn_stage(state, summon_stage_type)

    @classmethod
    # Lưu loại hành động cùng trạng thái tương ứng để giao diện phát lại.
    def _record_ai_turn_stage(
        cls,
        state: dict[str, Any],
        stage_type: str,
        **metadata: Any,
    ) -> None:
        stages = state.setdefault("_ai_turn_stages", [])
        stages.append(
            {
                "type": stage_type,
                "state": cls._ai_stage_snapshot(state),
                **metadata,
            }
        )

    # Thử các Phép hợp lệ, mô phỏng Chain rồi chọn nước đi có lợi nhất.
    @staticmethod
    def _ai_discard_value(state: Mapping[str, Any], card: Mapping[str, Any]) -> float:
        card_id = card.get("card_id", "")
        if card.get("category") == "monster":
            level = int(card.get("level", card.get("lv", 0)) or 0)
            atk = int(card.get("atk", card.get("base_atk", 0)) or 0)
            if card_id in {"m-the-white-stone-of-ancients", "m-night-assailant", "m-electromagnetic-turtle"}:
                return 2.0
            if level >= 7 and not any(m for m in state["players"]["ai"]["monster_zone"] if m):
                return 8.0 + atk / 1000.0
            return 14.0 + atk / 200.0
        if card_id in {"s-pot-of-greed", "s-monster-reborn", "s-raigeki", "s-heavy-storm", "s-dark-hole"}:
            return 40.0
        return 18.0

    def _ai_resolve_pending_decision_in_sim(self, state: dict[str, Any]) -> bool:
        """Tự động giải quyết các pending_decision cho AI trong lúc mô phỏng hoặc thực chiến."""
        for _ in range(6):
            pending = state.get("pending_decision")
            if not isinstance(pending, Mapping) or pending.get("player") != "ai":
                return not state.get("pending_decision")
            ptype = pending.get("type")
            try:
                if ptype in {"twin_twisters_discard", "spell_reproduction_discard", "magical_stone_excavation_discard", "burning_dragon_discard", "graceful_charity_discard"}:
                    source_id = pending.get("source_instance_id")
                    count = int(pending.get("count", 1) or 1)
                    hand = [
                        c for c in state["players"]["ai"]["hand"]
                        if c and c.get("instance_id") != source_id
                    ]
                    if ptype == "spell_reproduction_discard":
                        hand = [c for c in hand if c.get("category") == "spell"]
                    if len(hand) < count:
                        return False
                    hand.sort(key=lambda c: self._ai_discard_value(state, c))
                    chosen = [c["instance_id"] for c in hand[:count]]
                    complete_pending_discard(state, "ai", chosen)
                    continue

                if ptype == "select_field_cards":
                    eligible_ids = pending.get("eligible_target_instance_ids") or []
                    min_c = int(pending.get("min_count", 1) or 1)
                    max_c = int(pending.get("max_count", min_c) or min_c)
                    scored = []
                    for tid in eligible_ids:
                        found = find_card(state, tid)
                        if not found:
                            continue
                        owner, zone, _, card = found
                        val = 0.0
                        if is_enemy_nibelungs_ring(card, "ai"):
                            val = 120.0
                        elif owner == "player":
                            if zone == "monster_zone":
                                val = 50.0 + (0.0 if card.get("face_down") else current_stats(state, tid)["atk"] / 100.0)
                            elif not is_own_nibelungs_ring(card, "ai"):
                                val = 35.0
                            else:
                                val = -100.0
                        else:
                            val = -80.0
                        scored.append((val, tid))
                    scored.sort(reverse=True)
                    chosen = [tid for val, tid in scored[:max_c] if val > 0 or len(scored) <= min_c]
                    if len(chosen) < min_c:
                        chosen = [tid for _, tid in scored[:min_c]]
                    if len(chosen) < min_c:
                        return False
                    complete_pending_card_selection(state, "ai", chosen)
                    continue

                if ptype == "dimension_fusion_select":
                    eligible_cards = pending.get("eligible_cards") or []
                    eligible_ids = pending.get("eligible_target_instance_ids") or []
                    max_c = int(pending.get("max_count", len(eligible_ids)) or len(eligible_ids))
                    atk_by_id = {
                        c.get("instance_id"): int(c.get("atk") or 0)
                        for c in eligible_cards
                        if isinstance(c, Mapping) and c.get("instance_id")
                    }
                    ranked = sorted(eligible_ids, key=lambda cid: atk_by_id.get(cid, 0), reverse=True)
                    chosen = ranked[:max_c]
                    if not chosen:
                        return False
                    complete_pending_card_selection(state, "ai", chosen)
                    continue

                if ptype in {"select_graveyard_card", "select_deck_card", "select_blue_eyes_summon"}:
                    eligible_ids = pending.get("eligible_target_instance_ids") or []
                    if not eligible_ids and isinstance(pending.get("eligible_cards"), list):
                        eligible_ids = [c["instance_id"] for c in pending["eligible_cards"] if c.get("instance_id")]
                    min_c = int(pending.get("min_count", 1 if ptype != "select_blue_eyes_summon" else 0) or 0)
                    if not eligible_ids:
                        if min_c == 0:
                            complete_pending_card_selection(state, "ai", [])
                            continue
                        return False
                    def gy_score(tid: str) -> float:
                        found = find_card(state, tid)
                        if not found:
                            return 0.0
                        c = found[3]
                        cid = c.get("card_id", "")
                        if cid in {"s-pot-of-greed", "s-monster-reborn", "s-raigeki", "s-heavy-storm", "m-blue-eyes-white-dragon"}:
                            return 100.0
                        return float(c.get("atk", 0) or 0) / 100.0 + 10.0
                    ranked = sorted(eligible_ids, key=gy_score, reverse=True)
                    pick_count = max(min_c, min(1, len(ranked)))
                    complete_pending_card_selection(state, "ai", ranked[:pick_count])
                    continue
            except DuelRuleError:
                return False
            return False
        return not state.get("pending_decision")

    def _ai_execute_effect_for_sim(
        self,
        state: Mapping[str, Any],
        *,
        source_id: str,
        card_id: str,
        effect_id: str,
        target_instance_ids: tuple[str, ...],
        payload: Mapping[str, Any],
    ) -> dict[str, Any] | None:
        try:
            if card_id == "s-twin-twisters" or card_id in SPELL_RECOVERY_RULES:
                sim = deepcopy(dict(state))
                sim.pop("_ai_turn_stages", None)
                activated = self._activate_effect(
                    sim,
                    "ai",
                    {
                        "type": "activate_effect",
                        "source_instance_id": source_id,
                        "effect_id": effect_id,
                        "target_instance_ids": list(target_instance_ids),
                        "payload": dict(payload),
                    },
                )
            else:
                activated = self.effect_engine.activate(
                    state,
                    player="ai",
                    source_instance_id=source_id,
                    effect_id=effect_id,
                    target_instance_ids=target_instance_ids,
                    payload=payload,
                )
            resolved = self._simulate_chain_resolution(activated)
            if resolved.get("pending_decision"):
                if not self._ai_resolve_pending_decision_in_sim(resolved):
                    return None
                resolved = self._simulate_chain_resolution(resolved)
            if resolved.get("pending_decision") or resolved.get("chain", {}).get("status") != "closed":
                return None
            return resolved
        except DuelRuleError:
            return None

    def _ai_collect_main_effect_candidates(
        self, state: Mapping[str, Any]
    ) -> list[tuple[str, str, str, tuple[str, ...], dict[str, Any], float]]:
        """Thu thập toàn bộ nước kích hoạt hiệu ứng hợp lệ ở Main Phase (Phép tay, Phép/Bẫy úp, Quái thú sân/tay)."""
        opponent = opponent_of("ai")
        target_ids: list[str] = []
        for owner in ("ai", opponent):
            for zone in ("hand", "monster_zone", "spell_trap_zone", "graveyard", "banished"):
                if owner == opponent and zone == "hand":
                    continue
                for card in state["players"][owner][zone]:
                    if not card:
                        continue
                    if owner == opponent and card.get("face_down", False) and zone == "monster_zone":
                        pass
                    elif owner == opponent and card.get("face_down", False) and zone != "spell_trap_zone":
                        continue
                    instance_id = card.get("instance_id")
                    if isinstance(instance_id, str):
                        target_ids.append(instance_id)

        sources: list[tuple[str, Mapping[str, Any]]] = [
            ("hand", card) for card in state["players"]["ai"]["hand"] if card
        ]
        for card in state["players"]["ai"]["spell_trap_zone"]:
            if card and card.get("face_down", False) and card.get("set_turn", 0) < state.get("turn", 1):
                sources.append(("spell_trap_zone", card))
        for card in state["players"]["ai"]["monster_zone"]:
            if card and not card.get("face_down", False) and not monster_effects_are_negated(state, card["instance_id"]):
                sources.append(("monster_zone", card))

        results: list[tuple[str, str, str, tuple[str, ...], dict[str, Any], float]] = []
        seen_keys: set[tuple[str, str, tuple[str, ...], str]] = set()
        ai_mon_power = sum(
            current_stats(state, m["instance_id"])["atk"]
            for m in state["players"]["ai"]["monster_zone"] if m
        )
        opp_mon_power = sum(
            (1200 if m.get("face_down") else current_stats(state, m["instance_id"])["atk"])
            for m in state["players"][opponent]["monster_zone"] if m
        )

        for source_zone, source in sources:
            card_id = source.get("card_id")
            source_id = source.get("instance_id")
            if not isinstance(card_id, str) or not isinstance(source_id, str):
                continue
            if card_id in {
                "m-kuriboh",
                "t-compulsory-evacuation-device",
                "t-magical-trick-mirror",
                "t-trap-hole",
                "t-dark-bribe",
                "t-magic-jammer",
                "t-seven-tools-of-the-bandit",
                "t-trap-jammer",
                "t-heavy-storm-duster",
            }:
                continue
            if card_id == "m-time-wizard":
                opp_count = sum(1 for m in state["players"][opponent]["monster_zone"] if m)
                if opp_count == 0 or (ai_mon_power >= opp_mon_power and state["players"]["ai"]["lp"] >= state["players"][opponent]["lp"]):
                    continue
            if card_id == "m-catapult-turtle":
                # Ở Main 1 chỉ dùng nếu đủ kết liễu hoặc không đánh được; Main 2 thoải mái hơn.
                pass

            if card_id == "s-lightning-storm":
                has_attack_mon = any(
                    m and not m.get("face_down", False) and m.get("position") == "attack"
                    for m in state["players"][opponent]["monster_zone"]
                ) and state.get("effect_protection", {}).get(opponent) != state.get("turn")
                has_backrow = any(
                    not (c.get("card_id") == NIBELUNGS_RING_ID and c.get("owner") == "ai")
                    for c in state["players"][opponent]["spell_trap_zone"]
                    if c
                ) or any(
                    c and c.get("card_id") == NIBELUNGS_RING_ID and c.get("owner") == opponent
                    for c in state["players"]["ai"]["spell_trap_zone"]
                )
                payload_options = tuple(
                    option
                    for option, enabled in (
                        ({"mode": "destroy_attack_monsters"}, has_attack_mon),
                        ({"mode": "destroy_spell_traps"}, has_backrow),
                    )
                    if enabled
                )
                if not payload_options:
                    continue
            else:
                payload_options = ({},)
            for effect in self.effect_engine.registry.for_card(card_id):
                if (
                    source_zone not in effect.source_zones
                    or effect.effect_type == "trigger"
                    or state.get("phase") not in effect.phases
                ):
                    continue
                target_sets = (
                    [(tid,) for tid in target_ids]
                    if effect.requires_target
                    else [()]
                )
                for target_tuple in target_sets:
                    if card_id == "s-shrink" and target_tuple:
                        target_info = find_card(state, target_tuple[0])
                        if not target_info or target_info[0] != opponent:
                            continue
                    for payload in payload_options:
                        dedup_key = (source_id, effect.effect_id, target_tuple, str(payload))
                        if dedup_key in seen_keys:
                            continue
                        seen_keys.add(dedup_key)
                        resolved = self._ai_execute_effect_for_sim(
                            state,
                            source_id=source_id,
                            card_id=card_id,
                            effect_id=effect.effect_id,
                            target_instance_ids=target_tuple,
                            payload=payload,
                        )
                        if resolved is None:
                            continue
                        score = self._ai_state_advantage(resolved)
                        if card_id in EQUIP_SPELL_IDS:
                            score += 8
                            if card_id in {"s-mask-of-the-accursed", NIBELUNGS_RING_ID} and target_tuple:
                                tid = target_tuple[0]
                                target = find_card(resolved, tid)
                                if target and target[0] == opponent:
                                    bonus = 18 if card_id == NIBELUNGS_RING_ID else 16
                                    score += bonus + current_stats(resolved, tid)["atk"] / 100
                                else:
                                    score -= 16
                        if card_id == "s-soul-exchange":
                            # Giữ điểm kích hoạt nhỏ để bộ combo bước 2 đánh giá Tribute Summon ngay sau đó.
                            score += 12
                        results.append((source_id, card_id, effect.effect_id, target_tuple, dict(payload), score))
        return results

    def _ai_best_second_combo_score(
        self, state: Mapping[str, Any], *, include_effects: bool = True
    ) -> float:
        """Ước lượng điểm tốt nhất sau thêm 1 bước combo (Triệu hồi hoặc kích hoạt hiệu ứng tiếp theo)."""
        best = self._ai_state_advantage(state)
        # Thử mô phỏng thêm Normal / Tribute Summon mạnh nhất đang có trên tay.
        if not state["normal_summon_used"]["ai"]:
            for card in state["players"]["ai"]["hand"]:
                if not card or card.get("category") != "monster":
                    continue
                plan = self._ai_summon_plan(state, card)
                if not plan:
                    continue
                zone_index, tribute_ids = plan
                try:
                    sim = deepcopy(dict(state))
                    sim.pop("_ai_turn_stages", None)
                    self._summon(
                        sim,
                        "ai",
                        {
                            "type": "summon",
                            "instance_id": card["instance_id"],
                            "zone_index": zone_index,
                            "tribute_instance_ids": tribute_ids,
                            "position": self._ai_summon_position(sim, card),
                        },
                    )
                    sim = self._simulate_chain_resolution(sim)
                    best = max(best, self._ai_state_advantage(sim))
                except DuelRuleError:
                    continue
        if include_effects:
            # Thử thêm hiệu ứng quái thú / phép tiếp theo (lấy tối đa top 6 ứng viên nhẹ).
            for _, _, _, _, _, next_score in self._ai_collect_main_effect_candidates(state)[:6]:
                if next_score > best:
                    best = next_score
        return best

    def _ai_activate_best_main_spell(self, state: dict[str, Any]) -> bool:
        baseline_score = self._ai_best_second_combo_score(state, include_effects=False)
        candidates = self._ai_collect_main_effect_candidates(state)
        if not candidates:
            return False

        # Sắp xếp top ứng viên và đánh giá combo 2 bước cho top 6 nước đi có triển vọng nhất.
        candidates.sort(key=lambda item: item[5], reverse=True)
        best_option = None
        best_score = baseline_score

        for index, (source_id, card_id, effect_id, target_tuple, payload, direct_score) in enumerate(candidates):
            eval_score = direct_score
            if index < 6 and not state.get("over"):
                sim = self._ai_execute_effect_for_sim(
                    state,
                    source_id=source_id,
                    card_id=card_id,
                    effect_id=effect_id,
                    target_instance_ids=target_tuple,
                    payload=payload,
                )
                if sim is not None:
                    combo_score = self._ai_best_second_combo_score(sim)
                    eval_score = max(direct_score, combo_score)
            if eval_score > best_score:
                best_score = eval_score
                best_option = (source_id, card_id, effect_id, target_tuple, payload)

        if not best_option:
            return False

        source_id, card_id, effect_id, target_instance_ids, payload = best_option
        if card_id == "s-twin-twisters" or card_id in SPELL_RECOVERY_RULES:
            activated = self._activate_effect(
                state,
                "ai",
                {
                    "type": "activate_effect",
                    "source_instance_id": source_id,
                    "effect_id": effect_id,
                    "target_instance_ids": list(target_instance_ids),
                    "payload": dict(payload),
                },
            )
            if activated is not state:
                state.clear()
                state.update(activated)
            if (state.get("pending_decision") or {}).get("player") == "ai":
                self._ai_resolve_pending_decision_in_sim(state)
        else:
            activated = self.effect_engine.activate(
                state,
                player="ai",
                source_instance_id=source_id,
                effect_id=effect_id,
                target_instance_ids=target_instance_ids,
                payload=payload,
            )
            if activated is not state:
                state.clear()
                state.update(activated)
        if state.get("_ai_turn_stages") is not None and state.get("chain", {}).get("status") == "open":
            stage_type = "spell" if card_id.startswith("s-") else "effect"
            self._record_ai_turn_stage(state, stage_type)
        self._advance_ai_chain_to_player_response(state)
        if (state.get("pending_decision") or {}).get("player") == "ai":
            self._ai_resolve_pending_decision_in_sim(state)
        if state.get("chain", {}).get("status") == "closed" and not state.get("pending_decision"):
            self._maybe_queue_mana_hand_summon(state)
        return True

    # Thực hiện các đòn tấn công hợp lệ và dừng khi cần chờ người chơi xử lý.
    def _ai_battle_phase(self, state: dict[str, Any], *, single_step: bool = False) -> bool:
        attacked_any = False
        for _ in range(10):
            if (
                state.get("over")
                or state.get("pending_decision")
                or state.get("phase") != "battle"
            ):
                return attacked_any
            if state.get("chain", {}).get("status") != "closed":
                if self._advance_ai_chain_to_player_response(state):
                    return attacked_any
                if state.get("chain", {}).get("status") != "closed":
                    return attacked_any
            attack = self._ai_choose_attack(state)
            if not attack:
                return attacked_any
            attacked_any = True
            attack_metadata = {
                "attacker_instance_id": attack[0],
                "defender_instance_id": attack[1],
            }
            self._attack(
                state,
                "ai",
                attack_metadata,
            )
            if state.get("chain", {}).get("status") == "open":
                if self._advance_ai_chain_to_player_response(state):
                    self._record_ai_turn_stage(
                        state,
                        "attack",
                        **attack_metadata,
                    )
                    return attacked_any
            if (
                state.get("pending_battle")
                and state.get("chain", {}).get("status") == "closed"
                and not state.get("pending_decision")
                and not state["pending_battle"].get("awaiting_resolution")
            ):
                if (
                    state["pending_battle"].get("attempted_attack_traps")
                    and not state.get("battle", {}).get("attack_cancelled")
                ):
                    self._record_ai_turn_stage(
                        state,
                        "trap",
                        **attack_metadata,
                    )
                if self._resolve_remaining_attack_traps(state):
                    if self._advance_ai_chain_to_player_response(state):
                        self._record_ai_turn_stage(
                            state,
                            "attack",
                            **attack_metadata,
                        )
                        return attacked_any
            if (
                state.get("pending_battle")
                and state.get("chain", {}).get("status") == "closed"
                and not state.get("pending_decision")
                and not state["pending_battle"].get("awaiting_resolution")
            ):
                self._prepare_pending_battle(state)
                self._resolve_pending_card_triggers(state)
            self._record_ai_turn_stage(
                state,
                "attack",
                **attack_metadata,
            )
            if (
                single_step
                or state.get("pending_decision")
                or state.get("chain", {}).get("status") != "closed"
                or state.get("pending_battle")
                or state.get("phase") != "battle"
            ):
                return attacked_any
        return attacked_any

    @classmethod
    # Chọn đòn tấn công có điểm heuristic cao nhất trong các lựa chọn hợp lệ.
    def _ai_choose_attack(
        cls,
        state: Mapping[str, Any],
    ) -> tuple[str, str | None] | None:
        attack_options = []
        for attacker in state["players"]["ai"]["monster_zone"]:
            attack_options.extend(
                cls._ai_attack_options_for_monster(state, attacker)
            )
        if not attack_options:
            return None
        _score, attacker_id, defender_id = max(
            attack_options,
            key=lambda option: option[0],
        )
        return attacker_id, defender_id

    @staticmethod
    # Liệt kê các mục tiêu tấn công hợp lệ và chấm điểm từng lựa chọn.
    def _ai_attack_options_for_monster(
        state: Mapping[str, Any],
        attacker: Mapping[str, Any] | None,
    ) -> list[tuple[int, str, str | None]]:
        if not attacker or not can_declare_attack(
            state,
            "ai",
            attacker["instance_id"],
        ):
            return []
        second_attack_available = (
            attacker.get("card_id") == "m-black-luster-soldier-envoy-of-the-beginning"
            and attacker.get("black_luster_second_attack") == state["turn"]
        )
        if (
            attacker["instance_id"] in state["attacked"]["ai"]
            and not second_attack_available
        ):
            return []
        opponent_monsters = [
            monster
            for monster in state["players"]["player"]["monster_zone"]
            if monster
        ]
        attack_value = current_stats(state, attacker["instance_id"])["atk"]
        if not opponent_monsters or can_direct_attack_through_nibelungs_ring(
            state, "ai"
        ):
            return [(attack_value, attacker["instance_id"], None)]
        attack_options = []
        for defender in opponent_monsters:
            if is_equipped_with_nibelungs_ring(state, defender["instance_id"]):
                continue
            if defender.get("face_down", False):
                attack_options.append(
                    (
                        50 + max(0, attack_value) // 100,
                        attacker["instance_id"],
                        defender["instance_id"],
                    )
                )
                continue
            defender_stats = current_stats(state, defender["instance_id"])
            defense_position = defender.get("position") == "defense"
            opposing_value = (
                defender_stats["def"] if defense_position else defender_stats["atk"]
            )
            if attack_value < opposing_value or (
                defense_position and attack_value == opposing_value
            ):
                continue
            destroy_value = defender_stats["atk"] // 20
            damage = 0 if defense_position else attack_value - opposing_value
            attack_options.append(
                (
                    100 + destroy_value + damage,
                    attacker["instance_id"],
                    defender["instance_id"],
                )
            )
        return attack_options

    @classmethod
    # Trả về điểm tấn công tốt nhất của một quái thú AI.
    def _ai_best_attack_score(
        cls,
        state: Mapping[str, Any],
        attacker: Mapping[str, Any],
    ) -> int:
        return max(
            (
                option[0]
                for option in cls._ai_attack_options_for_monster(
                    state,
                    attacker,
                )
            ),
            default=0,
        )

    # Mô phỏng hiệu ứng quái thú được sao chép và dùng nếu có lợi.
    def _ai_use_copied_monster_effects(self, state: dict[str, Any]) -> bool:
        pending_turn = state.get("_pending_ai_turn")
        if not isinstance(pending_turn, dict):
            return False
        used_sources = set(pending_turn.get("used_copy_effect_sources", []))
        for clone in list(state["players"]["ai"]["monster_zone"]):
            if (
                state.get("over")
                or not clone
                or clone.get("face_down", False)
                or clone.get("monster_effects_negated", False)
                or clone["instance_id"] in used_sources
            ):
                continue
            options = self.effect_engine.copied_monster_effect_options(
                state,
                player="ai",
                source_instance_id=clone["instance_id"],
            )
            if not options:
                continue

            baseline_score = self._ai_state_advantage(state)
            best_option = None
            best_score = baseline_score
            for option in options:
                try:
                    activated = self.effect_engine.activate(
                        state,
                        player="ai",
                        source_instance_id=option["source_instance_id"],
                        effect_id=option["effect_id"],
                        target_instance_ids=option["target_instance_ids"],
                    )
                except DuelRuleError:
                    continue
                resolved = self._simulate_chain_resolution(activated)
                score = self._ai_state_advantage(resolved)
                if score > best_score:
                    best_score = score
                    best_option = option

            if not best_option:
                continue
            activated = self.effect_engine.activate(
                state,
                player="ai",
                source_instance_id=best_option["source_instance_id"],
                effect_id=best_option["effect_id"],
                target_instance_ids=best_option["target_instance_ids"],
            )
            if activated is not state:
                state.clear()
                state.update(activated)
            pending_turn = state.get("_pending_ai_turn")
            if not isinstance(pending_turn, dict):
                return False
            used_sources = set(pending_turn.get("used_copy_effect_sources", []))
            used_sources.add(clone["instance_id"])
            pending_turn["used_copy_effect_sources"] = list(used_sources)
            if self._advance_ai_chain_to_player_response(state):
                return True
        return False

    # Đánh giá và kích hoạt hiệu ứng Chiến Binh Giáp Đen / Chúa Rồng Hùng Mạnh cho AI.
    def _ai_use_chaos_monster_effects(self, state: dict[str, Any]) -> bool:
        pending_turn = state.get("_pending_ai_turn")
        if not isinstance(pending_turn, dict) or state.get("over"):
            return False
        tried_sources = set(pending_turn.get("used_chaos_effect_sources", []))
        baseline_score = self._ai_state_advantage(state)

        for monster in list(state["players"]["ai"]["monster_zone"]):
            if (
                state.get("over")
                or not monster
                or monster.get("face_down", False)
                or monster.get("monster_effects_negated", False)
                or monster["instance_id"] in tried_sources
            ):
                continue
            card_id = monster.get("card_id")

            if card_id == BLACK_LUSTER_SOLDIER_ID:
                bls_atk = current_stats(state, monster["instance_id"])["atk"]
                best_target = None
                best_score = baseline_score
                for opp_card in list(state["players"]["player"]["monster_zone"]):
                    if not opp_card:
                        continue
                    is_face_down = bool(opp_card.get("face_down", False))
                    if not is_face_down:
                        opp_stats = current_stats(state, opp_card["instance_id"])
                        is_hard_to_beat = (
                            max(opp_stats["atk"], opp_stats["def"]) >= bls_atk
                            or opp_card.get("card_id") == "m-marshmallon"
                        )
                        if not is_hard_to_beat:
                            continue
                    try:
                        activated = self.effect_engine.activate(
                            state,
                            player="ai",
                            source_instance_id=monster["instance_id"],
                            effect_id="banish_monster",
                            target_instance_ids=[opp_card["instance_id"]],
                        )
                    except DuelRuleError:
                        continue
                    resolved = self._simulate_chain_resolution(activated)
                    still_on_field = find_card(resolved, opp_card["instance_id"])
                    if still_on_field and still_on_field[1] == "monster_zone":
                        continue
                    score = self._ai_state_advantage(resolved)
                    if score > best_score:
                        best_score = score
                        best_target = opp_card["instance_id"]
                if best_target:
                    activated = self.effect_engine.activate(
                        state,
                        player="ai",
                        source_instance_id=monster["instance_id"],
                        effect_id="banish_monster",
                        target_instance_ids=[best_target],
                    )
                    state.clear()
                    state.update(activated)
                    tried_sources.add(monster["instance_id"])
                    state.setdefault("_pending_ai_turn", {})[
                        "used_chaos_effect_sources"
                    ] = list(tried_sources)
                    self._advance_ai_chain_to_player_response(state)
                    return True

            if card_id == CHAOS_EMPEROR_ID:
                try:
                    activated = self.effect_engine.activate(
                        state,
                        player="ai",
                        source_instance_id=monster["instance_id"],
                        effect_id="activate",
                    )
                except DuelRuleError:
                    continue
                resolved = self._simulate_chain_resolution(activated)
                resolved_score = self._ai_state_advantage(resolved)
                is_worth_wipe = (
                    resolved.get("winner") == "ai"
                    or (
                        resolved["players"]["ai"]["lp"] > 0
                        and resolved_score > baseline_score + 10
                    )
                )
                if not is_worth_wipe:
                    continue
                state.clear()
                state.update(activated)
                tried_sources.add(monster["instance_id"])
                state.setdefault("_pending_ai_turn", {})[
                    "used_chaos_effect_sources"
                ] = list(tried_sources)
                self._advance_ai_chain_to_player_response(state)
                return True
        return False

    # Giải quyết lượt ưu tiên của AI cho đến khi cần người chơi phản hồi.
    def _advance_ai_chain_to_player_response(self, state: dict[str, Any]) -> bool:
        for _ in range(16):
            chain = state.get("chain", {})
            if chain.get("status") == "closed":
                if self._has_pending_trap_hole_trigger(state):
                    self._record_ai_turn_stage_if_needed(state, "spell")
                self._resolve_pending_card_triggers(state)
                if state.get("pending_decision"):
                    return True
                if state.get("chain", {}).get("status") == "closed":
                    return False
                continue
            if chain.get("priority_player") == "player":
                links = chain.get("links") or []
                if links and links[-1].get("player") == "player":
                    updated = self.effect_engine.pass_priority(state, player="player")
                else:
                    options = self.effect_engine.chain_response_options(state, "player")
                    if len(options) == 1:
                        auto_option = options[0]
                        auto_source = find_card(state, auto_option["source_instance_id"])
                        auto_effect = self.effect_engine.registry.get(
                            auto_option["card_id"], auto_option["effect_id"]
                        )
                        if (
                            auto_source
                            and auto_effect.auto_chain
                            and auto_source[3].get("category") != "spell"
                            and auto_source[3].get("card_id") not in {
                                "m-kuriboh",
                                "m-electromagnetic-turtle",
                                "t-seven-tools-of-the-bandit",
                                "m-blue-eyes-solid-dragon",
                            }
                        ):
                            updated = self.effect_engine.activate(
                                state,
                                player="player",
                                source_instance_id=auto_option["source_instance_id"],
                                effect_id=auto_option["effect_id"],
                                target_instance_ids=auto_option["target_instance_ids"],
                            )
                            state.clear()
                            state.update(updated)
                            if state.get("_ai_turn_stages") is not None:
                                self._record_ai_turn_stage(state, "effect")
                            if updated.get("pending_decision"):
                                return True
                        else:
                            return True
                    elif options:
                        return True
                    else:
                        updated = self.effect_engine.pass_priority(state, player="player")
            elif chain.get("priority_player") == "ai":
                prev_links = len(chain.get("links") or [])
                updated = self._pass_ai_priority(state)
                state.clear()
                state.update(updated)
                if (
                    state.get("_ai_turn_stages") is not None
                    and state.get("chain", {}).get("status") == "open"
                    and len(state.get("chain", {}).get("links") or []) > prev_links
                ):
                    self._record_ai_turn_stage(state, "effect")
                continue
            else:
                return True
            state.clear()
            state.update(updated)
        return state.get("chain", {}).get("status") != "closed"

    # Kết thúc lượt AI, xử lý End Phase và chuyển lượt về cho người chơi.
    def _finish_ai_turn(self, state: dict[str, Any]) -> None:
        state.pop("_pending_ai_turn", None)
        if not state.get("over"):
            state["phase"] = "end"
            resolve_end_phase_effects(state, "ai")
            ending_turn = state["turn"]
            state["stat_modifiers"] = expire_effects(
                state,
                "phase_end",
                player="ai",
                turn=ending_turn,
                phase="end",
            )["stat_modifiers"]
            state["stat_modifiers"] = expire_effects(
                state,
                "turn_end",
                player="ai",
                turn=ending_turn,
            )["stat_modifiers"]
        if state.get("over"):
            return
        self._record_ai_turn_stage(state, "end")
        state["turn"] += 1
        state["turn_player"] = "player"
        state["phase"] = "draw"
        state["drawn_this_turn"] = False
        state["normal_summon_used"]["player"] = False
        state["attacked"]["player"] = []
        self._draw_player_turn_card(state)

    # Rút bài đầu lượt cho AI và xử lý hiệu ứng rút bài (kể cả Chiếc Nhẫn Của Nibelung).
    def _draw_ai_turn_card(self, state: dict[str, Any]) -> None:
        drawn, ring_id = self._perform_turn_draw(
            state, "ai", defer_ai_discard=True
        )
        self._record_ai_turn_stage(state, "draw")
        if state.get("over") or not ring_id:
            return
        drawn_monsters = [
            card
            for card in drawn
            if card.get("category") in {"monster", "fusion"}
        ]
        if not drawn_monsters:
            return
        discard_target = min(
            drawn_monsters,
            key=lambda card: int(card.get("atk") or card.get("base_atk") or 0),
        )
        move_card(state, discard_target["instance_id"], "ai", "graveyard")
        self._record_ai_turn_stage(state, "discard")

    # Chọn bài để Triệu hồi/đặt xuống, gồm các lượt Triệu hồi Đặc biệt hỗ trợ.
    def _set_ai_card(self, state: dict[str, Any]) -> None:
        hand = state["players"]["ai"]["hand"]
        if not hand:
            return
        card = self._ai_special_summon_candidate(state)
        summon_plan = None
        if card is None and not state["normal_summon_used"]["ai"]:
            summonable_monsters = []
            for candidate in hand:
                if (
                    candidate.get("category") != "monster"
                    or candidate.get("card_id")
                    in {
                        VALKYRION_ID,
                        CHAOS_EMPEROR_ID,
                        CHAOS_LEVIANEER_ID,
                        "m-black-luster-soldier-envoy-of-the-beginning",
                        "m-blue-eyes-alternative-white-dragon",
                        HORAKHTY_ID,
                    }
                ):
                    continue
                plan = self._ai_summon_plan(state, candidate)
                if plan:
                    summonable_monsters.append((candidate, plan))
            if summonable_monsters:
                def _summon_score(option: tuple[Mapping[str, Any], Any]) -> int:
                    mon = option[0]
                    cid = mon.get("card_id", "")
                    atk = int(mon.get("atk") or mon.get("base_atk") or 0)
                    if cid == "m-kaibaman" and any(
                        c and c.get("card_id") == "m-blue-eyes-white-dragon"
                        for c in hand
                    ):
                        return 3100
                    if cid == "m-gandora-the-dragon-of-destruction" and any(
                        m for m in state["players"][opponent_of("ai")]["monster_zone"] if m
                    ):
                        return 2800
                    if cid in {"m-blizzard-dragon", "m-blue-eyes-solid-dragon", "m-catapult-turtle"} and any(
                        m for m in state["players"][opponent_of("ai")]["monster_zone"] if m
                    ):
                        return atk + 400
                    return atk

                card, summon_plan = max(
                    summonable_monsters,
                    key=_summon_score,
                )
        if card is None:
            settable_cards = [
                candidate
                for candidate in hand
                if (candidate.get("category") == "trap" and not trap_effect_is_negated(state, "ai"))
                or (
                    candidate.get("category") == "spell"
                    and (
                        candidate.get("card_id") in QUICK_SPELL_IDS
                        or candidate.get("spellType") == "Tức Thời"
                        or candidate.get("spell_type") == "Tức Thời"
                    )
                )
            ]
            if settable_cards and any(
                field_card is None
                for field_card in state["players"]["ai"]["spell_trap_zone"]
            ):
                card = next(
                    (
                        candidate
                        for candidate in settable_cards
                        if candidate.get("category") == "trap"
                    ),
                    settable_cards[-1],
                )
        if card is None:
            return
        if card.get("card_id") == "m-black-luster-soldier-envoy-of-the-beginning":
            grave = state["players"]["ai"]["graveyard"]
            light = next(
                (
                    candidate
                    for candidate in grave
                    if candidate.get("category") in {"monster", "fusion"}
                    and str(candidate.get("attribute") or "").upper() == "LIGHT"
                ),
                None,
            )
            dark = next(
                (
                    candidate
                    for candidate in grave
                    if candidate.get("category") in {"monster", "fusion"}
                    and str(candidate.get("attribute") or "").upper() == "DARK"
                ),
                None,
            )
            if (
                light
                and dark
                and card.get("category") == "monster"
                and any(
                    field_card is None
                    for field_card in state["players"]["ai"]["monster_zone"]
                )
            ):
                self._special_summon_black_luster_soldier(
                    state,
                    "ai",
                    {
                        "source_instance_id": card["instance_id"],
                        "tribute_instance_ids": [
                            light["instance_id"],
                            dark["instance_id"],
                        ],
                        "position": self._ai_summon_position(state, card),
                    },
                )
            return
        if card.get("card_id") == CHAOS_EMPEROR_ID:
            light = next(
                (
                    candidate
                    for candidate in state["players"]["ai"]["graveyard"]
                    if candidate.get("category") in {"monster", "fusion"}
                    and str(candidate.get("attribute") or "").upper() == "LIGHT"
                ),
                None,
            )
            dark = next(
                (
                    candidate
                    for candidate in state["players"]["ai"]["graveyard"]
                    if candidate.get("category") in {"monster", "fusion"}
                    and str(candidate.get("attribute") or "").upper() == "DARK"
                ),
                None,
            )
            if (
                light
                and dark
                and card.get("category") == "monster"
                and any(
                    field_card is None
                    for field_card in state["players"]["ai"]["monster_zone"]
                )
            ):
                self._special_summon_chaos_emperor(
                    state,
                    "ai",
                    {
                        "source_instance_id": card["instance_id"],
                        "tribute_instance_ids": [
                            light["instance_id"],
                            dark["instance_id"],
                        ],
                        "position": self._ai_summon_position(state, card),
                    },
                )
            return
        if card.get("card_id") == CHAOS_LEVIANEER_ID:
            grave = state["players"]["ai"]["graveyard"]
            light = [
                candidate
                for candidate in grave
                if candidate.get("category") in {"monster", "fusion"}
                and str(candidate.get("attribute") or "").upper() == "LIGHT"
            ]
            dark = [
                candidate
                for candidate in grave
                if candidate.get("category") in {"monster", "fusion"}
                and str(candidate.get("attribute") or "").upper() == "DARK"
            ]
            if card.get("category") != "monster":
                return
            materials = []
            free_slots = sum(
                field_card is None
                for field_card in state["players"]["ai"]["monster_zone"]
            )
            light_material_ids = {material["instance_id"] for material in light[:2]}
            if (
                len(light) >= 2
                and free_slots >= 2
                and any(
                    candidate.get("category") in {"monster", "fusion"}
                    and candidate["instance_id"] not in light_material_ids
                    and _can_be_special_summoned(candidate)
                    for candidate in grave
                )
            ):
                materials = light[:2]
            elif len(dark) >= 2 and state["players"]["player"]["hand"]:
                materials = dark[:2]
            elif light and dark:
                materials = [light[0], dark[0]]
            else:
                materials = (light + dark)[:2]
            if len(materials) == 2 and any(
                field_card is None
                for field_card in state["players"]["ai"]["monster_zone"]
            ):
                self._special_summon_levianeer(
                    state,
                    "ai",
                    {
                        "source_instance_id": card["instance_id"],
                        "tribute_instance_ids": [
                            material["instance_id"] for material in materials
                        ],
                    },
                )
            return
        if card.get("category") == "monster":
            if not summon_plan:
                summon_plan = self._ai_summon_plan(state, card)
            if not summon_plan:
                return
            free_index, tribute_ids = summon_plan
            position = self._ai_summon_position(state, card)
            if position == "defense" and card.get("card_id") not in GOD_CARD_IDS:
                self._set_card(
                    state,
                    "ai",
                    {
                        "instance_id": card["instance_id"],
                        "zone_index": free_index,
                        "tribute_instance_ids": tribute_ids,
                    },
                )
            else:
                self._summon(
                    state,
                    "ai",
                    {
                        "instance_id": card["instance_id"],
                        "zone_index": free_index,
                        "position": "attack",
                        "tribute_instance_ids": tribute_ids,
                    },
                )
            return
        if card.get("category") not in {"spell", "trap"}:
            return
        if has_duplicate_spell_trap_on_field(state, "ai", card.get("card_id")):
            return
        zone = state["players"]["ai"]["spell_trap_zone"]
        free_index = next(
            (index for index, field_card in enumerate(zone) if field_card is None),
            None,
        )
        if free_index is None:
            return
        self._set_card(
            state,
            "ai",
            {
                "instance_id": card["instance_id"],
                "zone_index": free_index,
            },
        )

    @staticmethod
    # Kiểm tra Flip Summon có bị Slifer bên đối thủ tiêu diệt ngay hay không.
    def _ai_flip_summon_safe_from_slifer(
        state: Mapping[str, Any], atk: int
    ) -> bool:
        slifer_active = any(
            card
            and not card.get("face_down", False)
            and card.get("card_id") == "m-slifer-the-sky-dragon"
            and not monster_effects_are_negated(state, card["instance_id"])
            for card in state["players"]["player"]["monster_zone"]
        )
        return not slifer_active or atk > 2000

    @classmethod
    # Kiểm tra quái thú AI nếu đặt ở thế Công có đòn tấn công có lợi hay không.
    def _ai_has_profitable_attack_in_attack(
        cls,
        state: Mapping[str, Any],
        stats: Mapping[str, int],
    ) -> bool:
        atk = stats["atk"]
        def_val = stats["def"]
        if atk <= 0:
            return False
        player_monsters = [
            card for card in state["players"]["player"]["monster_zone"] if card
        ]
        if not player_monsters:
            return True

        face_up_player = [
            card for card in player_monsters if not card.get("face_down", False)
        ]
        if not face_up_player:
            return atk >= 1500 and atk >= def_val

        player_lp = state["players"]["player"]["lp"]
        strongest_player_atk = max(
            current_stats(state, card["instance_id"])["atk"]
            for card in face_up_player
        )
        for defender in face_up_player:
            defender_stats = current_stats(state, defender["instance_id"])
            if defender.get("position") == "defense":
                if atk > defender_stats["def"] and (
                    atk >= strongest_player_atk or def_val < strongest_player_atk
                ):
                    return True
            else:
                if atk > defender_stats["atk"]:
                    if (
                        atk - defender_stats["atk"] >= player_lp
                        or atk >= strongest_player_atk
                        or def_val <= strongest_player_atk
                    ):
                        return True
        return False

    # Chuyển quái thú AI giữa Thủ/Úp <-> Công trước Battle Phase nếu có lợi.
    def _ai_adjust_battle_positions(self, state: dict[str, Any]) -> bool:
        for card in list(state["players"]["ai"]["monster_zone"]):
            if not card or card.get("category") not in {"monster", "fusion"}:
                continue
            instance_id = card["instance_id"]
            if card.get("face_down", False):
                if card.get("set_turn") == state["turn"]:
                    continue
                probe = deepcopy(state)
                probe_card = find_card(probe, instance_id)
                if not probe_card:
                    continue
                probe_card[3]["face_down"] = False
                probe_card[3]["position"] = "attack"
                probe_stats = current_stats(probe, instance_id)
                if not self._ai_flip_summon_safe_from_slifer(state, probe_stats["atk"]):
                    continue
                if (
                    can_declare_attack(probe, "ai", instance_id)
                    and self._ai_has_profitable_attack_in_attack(probe, probe_stats)
                ):
                    self._flip_summon(state, "ai", {"instance_id": instance_id})
                    self._resolve_ai_summon_triggers(state, "summon")
                    return True
                continue

            cannot_switch = (
                (
                    card.get("summoned_turn") == state["turn"]
                    and not card.get("allow_position_change_on_summon_turn", False)
                )
                or card.get("flip_summoned_turn") == state["turn"]
                or card.get("position_changed_turn") == state["turn"]
                or instance_id in state.get("attacked", {}).get("ai", [])
                or not can_change_battle_position(state, "ai", instance_id)
            )
            if cannot_switch:
                continue

            if card.get("position") == "defense":
                probe = deepcopy(state)
                probe_card = find_card(probe, instance_id)
                if not probe_card:
                    continue
                probe_card[3]["position"] = "attack"
                probe_stats = current_stats(probe, instance_id)
                if (
                    can_declare_attack(probe, "ai", instance_id)
                    and self._ai_has_profitable_attack_in_attack(probe, probe_stats)
                ):
                    self._change_position(state, "ai", {"instance_id": instance_id})
                    self._record_ai_turn_stage(state, "position")
                    return True
            elif card.get("position") == "attack":
                stats = current_stats(state, instance_id)
                has_profitable_attack = (
                    can_declare_attack(state, "ai", instance_id)
                    and self._ai_has_profitable_attack_in_attack(state, stats)
                )
                if has_profitable_attack:
                    continue
                player_threat_atk = any(
                    defender
                    and not defender.get("face_down", False)
                    and current_stats(state, defender["instance_id"])["atk"] > stats["atk"]
                    for defender in state["players"]["player"]["monster_zone"]
                )
                if player_threat_atk:
                    self._change_position(state, "ai", {"instance_id": instance_id})
                    self._record_ai_turn_stage(state, "position")
                    return True
        return False

    @staticmethod
    # Chọn thế công hay thủ dựa trên khả năng thắng các quái thú đang lộ mặt.
    def _ai_summon_position(
        state: Mapping[str, Any],
        monster: Mapping[str, Any],
    ) -> str:
        attack = int(monster.get("atk") or monster.get("base_atk") or 0)
        opposing_monsters = [
            card for card in state["players"]["player"]["monster_zone"] if card
        ]
        if not opposing_monsters:
            return "attack"
        for defender in opposing_monsters:
            if defender.get("face_down", False):
                continue
            stats = current_stats(state, defender["instance_id"])
            opposing_value = (
                stats["def"]
                if defender.get("position") == "defense"
                else stats["atk"]
            )
            if attack > opposing_value:
                return "attack"
        return "defense"

    @staticmethod
    # Tìm quái thú Chaos trên tay đủ điều kiện Triệu hồi Đặc biệt.
    def _ai_special_summon_candidate(
        state: Mapping[str, Any],
    ) -> dict[str, Any] | None:
        hand = state["players"]["ai"]["hand"]
        if not any(card is None for card in state["players"]["ai"]["monster_zone"]):
            return None
        eligible_materials = [
            card
            for card in state["players"]["ai"]["graveyard"]
            if card.get("category") in {"monster", "fusion"}
            and str(card.get("attribute") or "").upper() in {"LIGHT", "DARK"}
        ]
        light = any(
            str(card.get("attribute") or "").upper() == "LIGHT"
            for card in eligible_materials
        )
        dark = any(
            str(card.get("attribute") or "").upper() == "DARK"
            for card in eligible_materials
        )
        candidates = []
        for card in hand:
            if card.get("category") != "monster":
                continue
            card_id = card.get("card_id")
            can_summon = (
                card_id in {
                    "m-black-luster-soldier-envoy-of-the-beginning",
                    CHAOS_EMPEROR_ID,
                }
                and light
                and dark
            ) or (
                card_id == CHAOS_LEVIANEER_ID
                and len(eligible_materials) >= 2
            )
            if can_summon:
                candidates.append(card)
        if not candidates:
            return None
        return max(
            candidates,
            key=lambda card: int(card.get("atk") or card.get("base_atk") or 0),
        )

    # Bỏ lá ít giá trị hơn làm chi phí rồi Triệu hồi Đặc biệt Tricky.
    def _ai_summon_tricky(self, state: dict[str, Any]) -> bool:
        hand = state["players"]["ai"]["hand"]
        if (
            state.get("pending_decision")
            or state.get("phase") not in MAIN_PHASES
            or not any(
                card is None for card in state["players"]["ai"]["monster_zone"]
            )
            or len(hand) < 2
        ):
            return False
        tricky = next(
            (card for card in hand if card.get("card_id") == "m-the-tricky"),
            None,
        )
        if not tricky or not _can_be_special_summoned(tricky):
            return False

        discard = min(
            (card for card in hand if card["instance_id"] != tricky["instance_id"]),
            key=lambda card: (
                0 if card.get("category") == "monster" else 1,
                int(card.get("atk") or card.get("base_atk") or 0),
                card["instance_id"],
            ),
        )
        self._begin_tricky_summon(
            state,
            "ai",
            {"source_instance_id": tricky["instance_id"]},
        )
        complete_pending_discard(
            state,
            "ai",
            [discard["instance_id"]],
            defer_tricky_summon=True,
        )
        self._record_ai_turn_stage(state, "discard")
        if not _special_summon(state, "ai", tricky["instance_id"]):
            tricky_location = find_card(state, tricky["instance_id"])
            if tricky_location and tricky_location[:2] == ("ai", "hand"):
                raise DuelRuleError("AI không thể Triệu hồi Tricky sau khi trả chi phí.")
        return True

    # Đánh giá việc trang bị hoặc tháo trang bị quái thú Union.
    def _ai_use_union_monsters(self, state: dict[str, Any]) -> None:
        if state.get("pending_decision") or state.get("phase") not in MAIN_PHASES:
            return
        free_monster_zone = any(
            card is None for card in state["players"]["ai"]["monster_zone"]
        )
        equipped_y_dragon = next(
            (
                card
                for card in state["players"]["ai"]["spell_trap_zone"]
                if card
                and card.get("card_id") == "m-y-dragon-head"
                and card.get("union_equipped")
                and not card.get("face_down", False)
                and state.get("effect_uses", {}).get(
                    f"{card['instance_id']}:m-y-dragon-head:union"
                ) != state["turn"]
            ),
            None,
        )
        if free_monster_zone and equipped_y_dragon:
            target = find_card(
                state,
                equipped_y_dragon.get("target_instance_id"),
            )
            if target and target[0] == "ai" and target[1] == "monster_zone":
                current_attack_score = self._ai_best_attack_score(state, target[3])
                projected_state = deepcopy(state)
                self._use_union_monster_effect(
                    projected_state,
                    "ai",
                    {
                        "mode": "detach",
                        "source_instance_id": equipped_y_dragon["instance_id"],
                    },
                )
                projected_target = find_card(
                    projected_state,
                    equipped_y_dragon.get("target_instance_id"),
                )
                projected_y_dragon = find_card(
                    projected_state,
                    equipped_y_dragon["instance_id"],
                )
                projected_attack_score = (
                    self._ai_best_attack_score(projected_state, projected_target[3])
                    + self._ai_best_attack_score(projected_state, projected_y_dragon[3])
                    if projected_target and projected_y_dragon
                    else 0
                )
                if projected_attack_score > current_attack_score:
                    self._use_union_monster_effect(
                        state,
                        "ai",
                        {
                            "mode": "detach",
                            "source_instance_id": equipped_y_dragon["instance_id"],
                        },
                    )
                    return
        targets = [
            card
            for card in state["players"]["ai"]["monster_zone"]
            if card
            and card.get("card_id") in {"m-x-head-cannon", "m-y-dragon-head"}
            and not card.get("face_down", False)
        ]
        if not targets or not any(
            card is None for card in state["players"]["ai"]["spell_trap_zone"]
        ):
            return
        union_card = next(
            (
                card
                for zone in ("hand", "monster_zone")
                for card in state["players"]["ai"][zone]
                if card
                and card.get("card_id") in {"m-y-dragon-head", "m-z-metal-tank"}
                and not card.get("union_equipped", False)
                and not card.get("face_down", False)
                and state.get("effect_uses", {}).get(
                    f"{card['instance_id']}:{card['card_id']}:union"
                ) != state["turn"]
                and (
                    zone != "monster_zone"
                    or not monster_effects_are_negated(state, card["instance_id"])
                )
            ),
            None,
        )
        if union_card:
            target_ids = (
                {"m-x-head-cannon"}
                if union_card.get("card_id") == "m-y-dragon-head"
                else {"m-x-head-cannon", "m-y-dragon-head"}
            )
            target = next(
                (card for card in targets if card.get("card_id") in target_ids),
                None,
            )
            if not target:
                return
            self._use_union_monster_effect(
                state,
                "ai",
                {
                    "mode": "equip",
                    "source_instance_id": union_card["instance_id"],
                    "target_instance_id": target["instance_id"],
                },
            )

    @classmethod
    # Tìm ô triệu hồi và nhóm Tribute hợp lệ cho quái thú trên tay.
    def _ai_summon_plan(
        cls, state: Mapping[str, Any], monster: Mapping[str, Any]
    ) -> tuple[int, list[str]] | None:
        if state["normal_summon_used"]["ai"]:
            return None
        zone = state["players"]["ai"]["monster_zone"]
        required = cls._required_tributes(monster)
        tribute_candidates = [
            card
            for card in zone
            if card is not None
            and not is_equipped_with_nibelungs_ring(state, card["instance_id"])
        ]
        tribute_ids: list[str] = []
        if required:
            for tribute_count in range(1, min(required, len(tribute_candidates)) + 1):
                for selection in combinations(tribute_candidates, tribute_count):
                    if sum(
                        cls._tribute_value(
                            tribute,
                            monster,
                            required,
                        )
                        for tribute in selection
                    ) == required:
                        tribute_ids = [
                            tribute["instance_id"] for tribute in selection
                        ]
                        break
                if tribute_ids:
                    break
            if not tribute_ids:
                return None
        tribute_indexes = {
            index
            for index, field_card in enumerate(zone)
            if field_card and field_card["instance_id"] in tribute_ids
        }
        zone_index = next(
            (
                index
                for index, field_card in enumerate(zone)
                if field_card is None or index in tribute_indexes
            ),
            None,
        )
        return (zone_index, tribute_ids) if zone_index is not None else None

    # Chọn phản hồi Chain nếu mô phỏng cho thấy có lợi; nếu không thì bỏ lượt.
    def _pass_ai_priority(self, state: dict[str, Any]) -> dict[str, Any]:
        if state.get("mode", "ai") == "pvp":
            working = state
            for _ in range(16):
                chain = working.get("chain", {})
                if (
                    chain.get("status") != "open"
                    or working.get("over")
                    or working.get("pending_decision")
                ):
                    break
                priority_player = chain.get("priority_player")
                if priority_player not in {"player", "ai"}:
                    break
                links = chain.get("links") or []
                if not (links and links[-1].get("player") == priority_player):
                    options = self.effect_engine.chain_response_options(
                        working, priority_player
                    )
                    if filter_chain_response_options_for_player(
                        working, priority_player, options
                    ):
                        break
                working = self.effect_engine.pass_priority(
                    working, player=priority_player
                )
            return working
        chain = state.get("chain", {})
        if chain.get("status") == "open" and chain.get("priority_player") == "ai":
            baseline = self._simulate_chain_resolution(state)
            baseline_score = self._ai_state_advantage(baseline)
            best_option = None
            best_score = baseline_score

            for option in self.effect_engine.chain_response_options(state, "ai"):
                response_state = self.effect_engine.activate(
                    state,
                    player="ai",
                    source_instance_id=option["source_instance_id"],
                    effect_id=option["effect_id"],
                    target_instance_ids=option["target_instance_ids"],
                )
                resolved = self._simulate_chain_resolution(response_state)
                score = self._ai_state_advantage(resolved)
                if score > best_score:
                    best_score = score
                    best_option = option

            if best_option:
                return self.effect_engine.activate(
                    state,
                    player="ai",
                    source_instance_id=best_option["source_instance_id"],
                    effect_id=best_option["effect_id"],
                    target_instance_ids=best_option["target_instance_ids"],
                )
            return self.effect_engine.pass_priority(state, player="ai")
        return state

    @staticmethod
    # Ước lượng lợi thế hai bên để AI so sánh các trạng thái sau mô phỏng.
    def _ai_state_advantage(state: Mapping[str, Any]) -> float:
        def player_value(player: str) -> float:
            zones = state["players"][player]
            value = zones["lp"] / 100
            value += len(zones["hand"]) * 20
            value += len(zones["deck"]) * 1
            value += len(zones["extra_deck"]) * 1
            for card in zones["spell_trap_zone"]:
                if not card:
                    continue
                if is_enemy_nibelungs_ring(card, player):
                    value -= 45
                else:
                    value += 12
            for card in zones["monster_zone"]:
                if card:
                    if player == "player" and card.get("face_down", False):
                        value += 40
                    else:
                        stats = current_stats(state, card["instance_id"])
                        value += 40 + max(0, stats["atk"]) / 100
            for card in zones["graveyard"]:
                if not card.get(CRUSH_CARD_VIRUS_GY_LOCK):
                    value += 2
            return value

        advantage = player_value("ai") - player_value("player")
        if state.get("phase") == "main1" and state.get("turn_player") == "ai" and not (state.get("turn") == 1 and state.get("first_player") == "ai"):
            opp_monsters = [m for m in state["players"]["player"]["monster_zone"] if m]
            if not opp_monsters:
                direct_atk = sum(
                    current_stats(state, m["instance_id"])["atk"]
                    for m in state["players"]["ai"]["monster_zone"]
                    if m and m.get("position", "attack") == "attack" and can_declare_attack(state, "ai", m["instance_id"])
                )
                advantage += direct_atk / 180.0
        if state.get("winner") == "ai":
            advantage += 100000
        elif state.get("winner") == "player":
            advantage -= 100000
        return advantage
