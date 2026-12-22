"""Positions after scripted entrances, in local Emerald map coordinates."""
# Route101_EventScript_StartBirchRescue, Littleroot's front door,
# ScottExitBattleTent and the Lavaridge rival's permanent position.
STOPS = {
    # Encounter positions after DeoxysApproach and HoOhApproach.
    'FLAG_HIDE_DEOXYS': (15, 10),
    'FLAG_HIDE_HO_OH': (12, 9),
    'FLAG_HIDE_ROUTE_101_BIRCH_ZIGZAGOON_BATTLE': (4, 13),
    'FLAG_HIDE_ROUTE_101_ZIGZAGOON': (5, 13),
    'FLAG_HIDE_LITTLEROOT_TOWN_MOM_OUTSIDE': (5, 9),
    'FLAG_HIDE_SLATEPORT_CITY_SCOTT': (10, 13),
    'FLAG_HIDE_LAVARIDGE_TOWN_RIVAL': (11, 9),
    # Route104_EventScript_TrySetRivalPos and ScientistApproachPlayer.
    'FLAG_HIDE_ROUTE_104_RIVAL': (17, 52),
    'FLAG_HIDE_RUSTBORO_CITY_SCIENTIST': (11, 16),
}

# In the atlas the parasols would completely conceal these four trainers.
# Use the adjacent sand, retaining the original step-in-place animations.
# Move Alyssa one tile clear of Cycling Road's railing for her 32px bike.
ATLAS_STOPS = {
    'Route109_EventScript_Lola': (23, 7),
    'Route109_EventScript_Chandler': (26, 7),
    'Route109_EventScript_Hailey': (18, 13),
    'Route109_EventScript_Elijah': (18, 56),
    'Route110_EventScript_Alyssa': (9, 39),
}

def position(name, event):
    flag = event['flag']
    # Show the encounter after the puzzle and a single Rayquaza pose.
    if flag in ('FLAG_HIDE_BIRTH_ISLAND_DEOXYS_TRIANGLE','FLAG_HIDE_SKY_PILLAR_TOP_RAYQUAZA_STILL'):
        return None
    # WinstrateExitHouse ends on Victor's tile. Only one family member
    # can stand there at once. Keep Victor for the combined view.
    if name == 'Route111' and (event['x'], event['y']) == (13, 113):
        return None
    # These dynamic IDs depend on story state. Neither is the generic May
    # placeholder emitted for rival events by the sprite exporter.
    if name == 'SouthernIsland_Interior' and flag in (
        'FLAG_HIDE_SOUTHERN_ISLAND_UNCHOSEN_EON_DUO_MON',
        'FLAG_HIDE_SOUTHERN_ISLAND_EON_STONE',
    ):
        return None
    # The falling player exists only during Mirage Tower's collapse.
    if flag == 'FLAG_HIDE_ROUTE_111_PLAYER_DESCENT':
        return None
    return ATLAS_STOPS.get(event['script'], STOPS.get(flag, (event['x'], event['y'])))
