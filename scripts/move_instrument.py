"""Instrument a disposable Emerald build for move previews. Never pass the source checkout."""
from pathlib import Path
import sys
game=Path(sys.argv[1])
if not (game/'.preview-copy').is_file():
    raise SystemExit('Use build_move_runtime.py to instrument a temporary copy.')
def replace(name, needle, replacement):
    f=game/'src'/(name+'.c')
    s=f.read_text()
    assert s.count(needle)==1,needle
    f.write_text(s.replace(needle,replacement))
# Configuration patched into a private, in-memory copy by the renderer.
replace('intro','void CB2_InitCopyrightScreenAfterBootup(void)\n{','''#include "battle_main.h"
#include "battle.h"
#include "event_data.h"
#include "constants/flags.h"
#include "constants/items.h"
#include "constants/species.h"
#include "constants/moves.h"
#include "constants/battle.h"
#include "pokemon.h"
#include "constants/pokemon.h"
const u32 gPreviewSettings[] = {0xC0DEFEED,0xF5A0DA7A,0,0,0,0,0};
static void PreviewStart(void)
{
    const volatile u32 *cfg = gPreviewSettings + 2;
    SetSaveBlocksPointers(0);
    ResetMenuAndMonGlobals();
    Sav2_ClearSetDefault();
    FlagSet(FLAG_BADGE08_GET);
    InitHeap(gHeap, HEAP_SIZE);
    gSaveBlock2Ptr->optionsTextSpeed = 2;
    CreateMon(&gPlayerParty[0],cfg[1],50,31,TRUE,0x12345678,OT_ID_PRESET,cfg[4]&1 ? 0x12345678 : 42);
    CreateMon(&gEnemyParty[0],cfg[2],50,31,TRUE,0x12345678,OT_ID_PRESET,cfg[4]&2 ? 0x12345678 : 42);
    gPlayerPartyCount = gEnemyPartyCount = 1;
    if (cfg[1] == SPECIES_DEOXYS || cfg[1] == SPECIES_MEW)
    {
        u8 fateful = TRUE;
        SetMonData(&gPlayerParty[0], MON_DATA_MODERN_FATEFUL_ENCOUNTER, &fateful);
    }
    SetMonMoveSlot(&gPlayerParty[0],cfg[0],0);
    if (cfg[0] == MOVE_HELPING_HAND || cfg[0] == MOVE_FOLLOW_ME
        || gBattleMoves[cfg[0]].target & (MOVE_TARGET_BOTH | MOVE_TARGET_FOES_AND_ALLY))
    {
        bool32 helping = cfg[0] == MOVE_HELPING_HAND;
        u16 ally = helping ? SPECIES_PLUSLE : SPECIES_ZANGOOSE;
        u16 foe = helping ? SPECIES_MINUN : SPECIES_LINOONE;
        gBattleTypeFlags |= BATTLE_TYPE_DOUBLE;
        CreateMon(&gPlayerParty[1], cfg[1] == ally ? SPECIES_LOUDRED : ally, 50, 31, TRUE, 123, OT_ID_PRESET, 42);
        CreateMon(&gEnemyParty[1], cfg[2] == foe ? SPECIES_DELCATTY : foe, 50, 31, TRUE, 456, OT_ID_PRESET, 42);
        gPlayerPartyCount = gEnemyPartyCount = 2;
    }
    // Give conditional moves a valid starting state before drawing the HUD.
    switch (cfg[0])
    {
    case MOVE_WISH: case MOVE_INGRAIN: case MOVE_RECOVER: case MOVE_MILK_DRINK: case MOVE_SOFT_BOILED:
    case MOVE_SLACK_OFF: case MOVE_MORNING_SUN: case MOVE_SYNTHESIS:
    case MOVE_MOONLIGHT: case MOVE_REST: case MOVE_SWALLOW:
    {
        u16 hp = GetMonData(&gPlayerParty[0], MON_DATA_MAX_HP) / 2;
        SetMonData(&gPlayerParty[0], MON_DATA_HP, &hp);
        break;
    }
    case MOVE_DREAM_EATER: case MOVE_NIGHTMARE:
    case MOVE_SNORE: case MOVE_SLEEP_TALK: case MOVE_REFRESH:
    {
        u32 status = cfg[0] == MOVE_REFRESH ? STATUS1_POISON : 3;
        bool32 target = cfg[0] == MOVE_DREAM_EATER || cfg[0] == MOVE_NIGHTMARE;
        SetMonData(target ? &gEnemyParty[0] : &gPlayerParty[0], MON_DATA_STATUS, &status);
        break;
    }
    case MOVE_BATON_PASS:
        CreateMon(&gPlayerParty[1], SPECIES_SWELLOW, 50, 31, TRUE, 123, OT_ID_PRESET, 42);
        gPlayerPartyCount = 2;
        break;
    case MOVE_ROAR: case MOVE_WHIRLWIND:
        CreateMon(&gEnemyParty[1], SPECIES_MIGHTYENA, 50, 31, TRUE, 123, OT_ID_PRESET, 42);
        gEnemyPartyCount = 2;
        break;
    case MOVE_FOLLOW_ME:
        SetMonMoveSlot(&gEnemyParty[0], MOVE_RETURN, 0);
        break;
    case MOVE_HELPING_HAND:
        SetMonMoveSlot(&gPlayerParty[1], MOVE_SHOCK_WAVE, 0);
        break;
    case MOVE_ASSIST:
        CreateMon(&gPlayerParty[1], SPECIES_MUDKIP, 5, 31, TRUE, 123, OT_ID_PRESET, 42);
        gPlayerPartyCount = 2;
        break;
    case MOVE_IMPRISON:
        SetMonMoveSlot(&gPlayerParty[0], MOVE_RETURN, 1);
        SetMonMoveSlot(&gEnemyParty[0], MOVE_RETURN, 1);
        break;
    case MOVE_TRICK:
    {
        u16 item = ITEM_ORAN_BERRY;
        SetMonData(&gPlayerParty[0], MON_DATA_HELD_ITEM, &item);
        break;
    }
    }
    SetMainCallback2(CB2_InitBattle);
}

void CB2_InitCopyrightScreenAfterBootup(void)
{
    PreviewStart();
    return;''')
replace('battle_main','    gBattleEnvironment = BattleSetup_GetEnvironmentId();','''    extern const volatile u32 gPreviewSettings[];
    gBattleEnvironment = gPreviewSettings[5] < 10 ? gPreviewSettings[5] : 9;''')
replace('battle_controller_player','static void PlayerHandleChooseAction(void)\n{','''extern void PreviewTick(void);
static void PlayerHandleChooseAction(void)
{
    gBattleControllerExecFlags = 0;
    gMain.callback1 = PreviewTick;
    return;''')
# Supply the second slot as the player's choice. Let the original battle
# script handle withdrawal, switch-in, send-out animation and cry.
replace('battle_controller_player',
        'if (gBattleTypeFlags & BATTLE_TYPE_ARENA && (gBattleBufferA[gActiveBattler][1] & 0xF) != PARTY_ACTION_CANT_SWITCH)',
        'if ((gCurrentMove == MOVE_BATON_PASS || (gBattleTypeFlags & BATTLE_TYPE_ARENA)) && (gBattleBufferA[gActiveBattler][1] & 0xF) != PARTY_ACTION_CANT_SWITCH)')
# Track actual engine commands, including reactions sent to the opponent.
for command,flag in (
    ('MoveAnimation', 'move == gPreviewSettings[2] || gPreviewSettings[2] == MOVE_NATURE_POWER || gPreviewSettings[2] == MOVE_MIRROR_MOVE ? 0x10 : 0'),
    ('HitAnimation', '0x20 | (1u << (12 + gActiveBattler))'),
    ('StatusAnimation', '0x40 | (1u << (16 + gActiveBattler))'),
    ('BattleAnimation','animationId == B_ANIM_FOCUS_PUNCH_SETUP ? 0x80000000u : animationId == B_ANIM_STATS_CHANGE ? (0x80 | (1u << (16 + gActiveBattler))) : (animationId == B_ANIM_FUTURE_SIGHT_HIT || animationId == B_ANIM_DOOM_DESIRE_HIT) ? 0x200000 : (animationId >= B_ANIM_RAIN_CONTINUES && animationId <= B_ANIM_HAIL_CONTINUES) ? 0x100000 : 0'),
):
    path=game/'src/battle_controllers.c'
    text=path.read_text()
    start=text.index('void BtlController_Emit'+command+'(')
    pos=text.index('{',start)+1
    text=text[:pos]+f"""
    extern volatile u32 gPreviewStage;
    extern const volatile u32 gPreviewSettings[];
    if (gPreviewStage & 0x100)
        gPreviewStage |= ({flag});
"""+text[pos:]
    path.write_text(text)
replace('battle_controllers','#include "global.h"', '#include "global.h"\n#include "constants/battle_anim.h"\n#include "constants/moves.h"')
replace('battle_main','static void BattleMainCB1(void)\n{','''#include "constants/battle_string_ids.h"
#include "constants/battle_move_effects.h"
#include "random.h"
extern const u8 *const gBattleScriptsForMoveEffects[];
#include "constants/items.h"
EWRAM_DATA volatile u32 gPreviewStage = 0;

// Use the original field, battler and delayed-effect callbacks, skipping
// the menus and intervening actions, never the game's countdown checks.
static u8 PreviewEndTurns(u16 move)
{
    switch (move)
    {
    case MOVE_PERISH_SONG: return 4;
    case MOVE_FUTURE_SIGHT: case MOVE_DOOM_DESIRE: return 3;
    case MOVE_WISH: case MOVE_YAWN: return 2;
    case MOVE_SUNNY_DAY: case MOVE_HAIL: case MOVE_SANDSTORM:
    case MOVE_RAIN_DANCE: case MOVE_INGRAIN: case MOVE_LEECH_SEED:
    case MOVE_TOXIC: case MOVE_POISON_POWDER: case MOVE_POISON_GAS:
    case MOVE_WILL_O_WISP: case MOVE_NIGHTMARE: case MOVE_CURSE:
    case MOVE_BIND: case MOVE_WRAP: case MOVE_FIRE_SPIN: case MOVE_CLAMP:
    case MOVE_WHIRLPOOL: case MOVE_SAND_TOMB: return 1;
    default: return 0;
    }
}

static void PreviewNextTurn(void);
static void PreviewTurn(void)
{
    extern const volatile u32 gPreviewSettings[];
    if (DoFieldEndTurnEffects() || DoBattlerEndTurnEffects() || HandleWishPerishSongOnTurnEnd())
        return;
    if (((gPreviewStage >> 23) & 7) < PreviewEndTurns(gPreviewSettings[2]) && !gBattleOutcome)
        PreviewNextTurn();
    else
        gPreviewStage = (gPreviewStage & ~0xF) | 4;
}

static void PreviewNextTurn(void)
{
    HandleEndTurn_ContinueBattle();
    TurnValuesCleanUp(TRUE);
    gPreviewStage += 1 << 23;
    // DoFieldEndTurnEffects checks for the original BattleTurnPassed callback.
}

// Run just the player's action. Both controllers must drain their command
// queues before stopping, or the target's reaction can be truncated.
static void PreviewLaunch(void)
{
    extern const volatile u32 gPreviewSettings[];
    u16 move = gPreviewSettings[2];
    HandleAction_UseMove();
    if (gBattlescriptCurrInstr == gBattleScriptsForMoveEffects[gBattleMoves[move].effect])
        gPreviewStage |= 0x40000000;
}

static void PreviewAction(u16 move, u32 flags)
{
    if (!gPreviewStage)
    {
        gPreviewStage = 0x101 | (gBattlersCount == 4 ? 0x400000 : 0);
        if (move == MOVE_ROAR || move == MOVE_WHIRLWIND)
            gBattleTypeFlags |= BATTLE_TYPE_TRAINER;
        gCurrentTurnActionNumber = 0;
        for (gActiveBattler = 0; gActiveBattler < gBattlersCount; gActiveBattler++)
            gBattlerByTurnOrder[gActiveBattler] = gActiveBattler;
        gActiveBattler = 0;
        gBattleStruct->chosenMovePositions[0] = 0;
        gChosenMoveByBattler[0] = move;
        gBattlerAttacker = 0;
        gBattleStruct->moveTarget[0] = GetMoveTarget(move, 0);
        if (move == MOVE_SPIT_UP || move == MOVE_SWALLOW)
            gDisableStructs[0].stockpileCounter = 1;
        if (move == MOVE_RECYCLE)
            gBattleStruct->usedHeldItems[0] = ITEM_ORAN_BERRY;
        if (move == MOVE_COUNTER || move == MOVE_MIRROR_COAT)
        {
            gProtectStructs[0].physicalDmg = gProtectStructs[0].specialDmg = 15;
            gProtectStructs[0].physicalBattlerId = gProtectStructs[0].specialBattlerId = 1;
        }
        if (move == MOVE_SKETCH || move == MOVE_MIMIC || move == MOVE_SPITE
            || move == MOVE_DISABLE || move == MOVE_ENCORE)
            gLastPrintedMoves[1] = gLastMoves[1] = gBattleMons[1].moves[0];
        if (move == MOVE_CONVERSION_2 || move == MOVE_MIRROR_MOVE)
        {
            gLastLandedMoves[0] = MOVE_RETURN;
            gLastHitByType[0] = TYPE_NORMAL;
            gBattleStruct->lastTakenMove[0] = MOVE_RETURN;
            gBattleStruct->lastTakenMove[1] = 0;
        }
        if (flags >> 4)
            SeedRng(flags >> 4);
        if (move == MOVE_WEATHER_BALL)
            gBattleWeather = B_WEATHER_RAIN_TEMPORARY;
        if (move == MOVE_RAPID_SPIN)
        {
            gSideStatuses[0] |= SIDE_STATUS_SPIKES;
            gSideTimers[0].spikesAmount = 1;
        }
        if (move == MOVE_BRICK_BREAK)
        {
            gSideStatuses[1] |= SIDE_STATUS_REFLECT;
            gSideTimers[1].reflectTimer = 3;
        }
        if (move == MOVE_THIEF || move == MOVE_COVET || move == MOVE_KNOCK_OFF)
            gBattleMons[1].item = ITEM_ORAN_BERRY;
        if (move == MOVE_HEAL_BELL || move == MOVE_AROMATHERAPY || move == MOVE_REFRESH)
        {
            gBattleMons[0].status1 = STATUS1_POISON;
            SetMonData(&gPlayerParty[0], MON_DATA_STATUS, &gBattleMons[0].status1);
        }
        if (move == MOVE_FOCUS_PUNCH)
        {
            gBattleMainFunc = PreviewLaunch;
            BattleScriptExecute(BattleScript_FocusPunchSetUp);
        }
        else
            PreviewLaunch();
    }
    else if (!gBattleControllerExecFlags)
    {
        if (move == MOVE_FOCUS_PUNCH && !(gPreviewStage & 0x40000000))
            gBattleMainFunc();
        else if (gPreviewStage & (7 << 23))
        {
            if (gBattleMainFunc == BattleTurnPassed)
                PreviewTurn();
            else
                gBattleMainFunc();
        }
        else if (gCurrentActionFuncId == B_ACTION_EXEC_SCRIPT)
            HandleAction_RunBattleScript();
        else if ((gHitMarker & HITMARKER_CHARGING) && !(gPreviewStage & 0x200))
        {
            // Complete the release turn without simulating an enemy action.
            gPreviewStage = (gPreviewStage & ~0x10) | 0x200;
            if (move == MOVE_BIDE)
            {
                gBattleMons[0].status2 &= ~STATUS2_BIDE;
                gBattleMons[0].status2 |= STATUS2_BIDE_TURN(1);
                gBideDmg[0] = 15;
                gBideTarget[0] = 1;
            }
            HandleAction_ActionFinished();
            gCurrentTurnActionNumber = 0;
            TurnValuesCleanUp(FALSE);
            HandleAction_UseMove();
        }
        else
        {
            u8 repeats = (gPreviewStage >> 26) & 7;
            if ((move == MOVE_FOLLOW_ME || move == MOVE_HELPING_HAND) && !repeats && (gPreviewStage & 0x10))
            {
                // In the same turn, aim at the ally for Follow Me or let
                // Plusle use the boost. Emerald resolves targeting and power.
                u8 actor = move == MOVE_FOLLOW_ME ? 1 : 2;
                if (gProtectStructs[2].helpingHand)
                    gPreviewStage |= 0x400;
                HandleAction_ActionFinished();
                gPreviewStage |= 1 << 26;
                gCurrentTurnActionNumber = actor;
                gBattleStruct->chosenMovePositions[actor] = 0;
                gChosenMoveByBattler[actor] = gBattleMons[actor].moves[0];
                gBattleStruct->moveTarget[actor] = actor == 1 ? 2 : 1;
                HandleAction_UseMove();
                return;
            }
            if ((move == MOVE_ROLLOUT || move == MOVE_ICE_BALL || move == MOVE_FURY_CUTTER)
                && repeats < 4 && gBattleMons[1].hp && gBattleMons[0].hp
                && (gPreviewStage & 0x10) && (move == MOVE_FURY_CUTTER
                    ? gDisableStructs[0].furyCutterCounter != 0 : gDisableStructs[0].rolloutTimer != 0))
            {
                HandleAction_ActionFinished();
                gCurrentTurnActionNumber = 0;
                TurnValuesCleanUp(FALSE);
                gPreviewStage += 1 << 26;
                HandleAction_UseMove();
                return;
            }
            if ((move == MOVE_ROAR || move == MOVE_WHIRLWIND) && gBattlerPartyIndexes[1] == 1)
                gPreviewStage |= 0x20000000;
            if (PreviewEndTurns(move) && (gPreviewStage & 0x10) && !gBattleOutcome)
            {
                HandleAction_ActionFinished();
                PreviewNextTurn();
                return;
            }
            if (move == MOVE_HELPING_HAND && gBattlersCount == 4 && gProtectStructs[2].helpingHand)
                gPreviewStage |= 0x400;
            if (move == MOVE_BATON_PASS && gBattlerPartyIndexes[0] == 1
                && gBattleMons[0].species == SPECIES_SWELLOW)
                gPreviewStage |= 0x800;
            gPreviewStage = (gPreviewStage & ~0xF) | 4;
        }
    }
    for (gActiveBattler = 0; gActiveBattler < gBattlersCount; gActiveBattler++)
        gBattlerControllerFuncs[gActiveBattler]();
}

void PreviewTick(void)
{
    extern const volatile u32 gPreviewSettings[];
    u16 move = gPreviewSettings[2];
    if ((gPreviewStage & 15) == 4)
        return;
    if (!(gPreviewSettings[6] & 4))
    {
        PreviewAction(move, gPreviewSettings[6]);
        return;
    }
    gActiveBattler = 0;
    if (gBattleControllerExecFlags)
    {
        gBattlerControllerFuncs[0]();
        return;
    }
    gBattlerAttacker = 0;
    gBattlerTarget = GetMoveTarget(move, 0);
    gCurrentMove = gChosenMove = move;
    switch (gPreviewStage)
    {
    case 0:
        BtlController_EmitPrintString(B_COMM_TO_CONTROLLER,STRINGID_USEDMOVE);
        break;
    case 1:
    case 2:
    case 3:
    {
        u8 effect = gBattleMoves[move].effect;
        u8 turn = gPreviewStage - 1;
        bool32 repeated = effect == EFFECT_DOUBLE_HIT || effect == EFFECT_MULTI_HIT || effect == EFFECT_TWINEEDLE;
        bool32 charge = move == MOVE_FLY || move == MOVE_DIG || move == MOVE_SKULL_BASH
            || move == MOVE_SKY_ATTACK || move == MOVE_SOLAR_BEAM || move == MOVE_BOUNCE
            || move == MOVE_BIDE || move == MOVE_RAZOR_WIND || move == MOVE_DIVE;
        if (turn && effect != EFFECT_TRIPLE_KICK && (turn > 1 || !(charge || repeated)))
        {
            gPreviewStage = 4;
            return;
        }
        if (move == MOVE_CURSE && !IS_BATTLER_OF_TYPE(0, TYPE_GHOST))
            turn = 1;
        BtlController_EmitMoveAnimation(B_COMM_TO_CONTROLLER,move,turn,gBattleMoves[move].power,0,gBattleMons[0].friendship,&gDisableStructs[0],0);
        break;
    }
    default:
        gPreviewStage = 4;
        return;
    }
    MarkBattlerForControllerExec(0);
    gPreviewStage = gPreviewStage == 3 ? 5 : gPreviewStage + 1;
}

static void BattleMainCB1(void)
{''')

# Let Emerald itself choose the special venue tiles and palettes.
bg=game/'src/battle_bg.c'
text=bg.read_text().replace('GetCurrentMapBattleScene()', '(gPreviewSettings[5] > 10 ? gPreviewSettings[5] - 10 : 0)')
text=text.replace('gBattleTypeFlags & BATTLE_TYPE_RAYQUAZA','gPreviewSettings[5] == 10')
bg.write_text("extern const volatile unsigned int gPreviewSettings[];\n"+text)

# No overworld save or TV broadcast queue exists in the standalone encounter.
replace('battle_tv','static void TrySetBattleSeminarShow(void)\n{',
        'static void TrySetBattleSeminarShow(void)\n{\n    return;')

# Use Emerald's own unattended text advance for unattended battle prompts.
replace('battle_message','        gTextFlags.autoScroll = FALSE;',
        '        gTextFlags.autoScroll = TRUE;')
