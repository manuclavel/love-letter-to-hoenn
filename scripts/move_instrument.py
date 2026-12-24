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
#include "pokemon.h"
#include "constants/pokemon.h"
const u32 gPreviewSettings[] = {0xC0DEFEED,0xF5A0DA7A,0,0,0,0,0};
static void PreviewStart(void)
{
    const volatile u32 *cfg = gPreviewSettings + 2;
    SetSaveBlocksPointers(0);
    ResetMenuAndMonGlobals();
    Sav2_ClearSetDefault();
    InitHeap(gHeap, HEAP_SIZE);
    gSaveBlock2Ptr->optionsTextSpeed = 2;
    CreateMon(&gPlayerParty[0],cfg[1],50,31,TRUE,0x12345678,OT_ID_PRESET,cfg[4]&1 ? 0x12345678 : 42);
    CreateMon(&gEnemyParty[0],cfg[2],50,31,TRUE,0x12345678,OT_ID_PRESET,cfg[4]&2 ? 0x12345678 : 42);
    gPlayerPartyCount = gEnemyPartyCount = 1;
    SetMonMoveSlot(&gPlayerParty[0],cfg[0],0);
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
replace('battle_main','static void BattleMainCB1(void)\n{','''#include "constants/battle_string_ids.h"
EWRAM_DATA volatile u32 gPreviewStage = 0;
void PreviewTick(void)
{
    extern const volatile u32 gPreviewSettings[];
    u16 move = gPreviewSettings[2];
    gActiveBattler = 0;
    if (gBattleControllerExecFlags)
    {
        gBattlerControllerFuncs[0]();
        return;
    }
    gBattlerAttacker = 0;
    gBattlerTarget = 1;
    gCurrentMove = gChosenMove = move;
    switch (gPreviewStage)
    {
    case 0:
        BtlController_EmitPrintString(B_COMM_TO_CONTROLLER,STRINGID_USEDMOVE);
        break;
    case 1:
    case 2:
        if (gPreviewStage == 2 && move != MOVE_FLY)
        {
            gPreviewStage = 4;
            return;
        }
        BtlController_EmitMoveAnimation(B_COMM_TO_CONTROLLER,move,gPreviewStage-1,gBattleMoves[move].power,0,70,&gDisableStructs[0],0);
        break;
    default:
        gPreviewStage = 4;
        return;
    }
    MarkBattlerForControllerExec(0);
    gPreviewStage++;
}

static void BattleMainCB1(void)
{''')

# Let Emerald itself choose the special venue tiles and palettes.
bg=game/'src/battle_bg.c'
text=bg.read_text().replace('GetCurrentMapBattleScene()', '(gPreviewSettings[5] > 10 ? gPreviewSettings[5] - 10 : 0)')
text=text.replace('gBattleTypeFlags & BATTLE_TYPE_RAYQUAZA','gPreviewSettings[5] == 10')
bg.write_text("extern const volatile unsigned int gPreviewSettings[];\n"+text)
