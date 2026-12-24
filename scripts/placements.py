"""Positions after scripted entrances, in local Emerald map coordinates."""
# Route101_EventScript_StartBirchRescue, Littleroot's front door,
# ScottExitBattleTent and the Lavaridge rival's permanent position.
STOPS = {
    # Both legendary approaches walk south three times before battle.
    'FLAG_HIDE_MARINE_CAVE_KYOGRE': (9, 25),
    'FLAG_HIDE_TERRA_CAVE_GROUDON': (17, 25),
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

def fixed_stage_pose(name, event, x, y, block):
    # Fixed stage positions from the map, never available to walkers.
    if event['movement_type']=='MOVEMENT_TYPE_FACE_DOWN' and (name,x,y,block) in {
        ('BattleFrontier_BattleArenaLobby',7,7,0x61f),
        ('MossdeepCity_Gym',23,7,0x619),('MossdeepCity_Gym',24,7,0x61a),
        ('MossdeepCity_GameCorner_1F',6,2,0x61d),('MossdeepCity_GameCorner_1F',4,2,0x61c),
    }:return True
    # Both scripted approaches end on terrain impassable to walkers.
    # Only the two exact stationary event poses are allowed there.
    return event['movement_type'] == 'MOVEMENT_TYPE_FACE_DOWN' and (
        name, event['graphics_id'], x, y, block
    ) in {
        ('TerraCave_End', 'OBJ_EVENT_GFX_GROUDON_FRONT', 17, 25, 0x175f),
        ('MarineCave_End', 'OBJ_EVENT_GFX_KYOGRE_FRONT', 9, 25, 0x1570),
    }


from atlas_maps import world

INTERIORS = {area['file'] for area in world['extra'] if area.get('indoor')}
VISIBLE_INTERIOR_FLAGS = {'FLAG_HIDE_GRANITE_CAVE_STEVEN','FLAG_HIDE_PETALBURG_GYM_NORMAN','FLAG_HIDE_MAUVILLE_GYM_WATTSON',
                          'FLAG_HIDE_PETALBURG_GYM_GREETER','FLAG_HIDE_FALLARBOR_HOUSE_PROF_COZMO',
                          'FLAG_HIDE_LITTLEROOT_TOWN_BIRCHS_LAB_BIRCH'}

def position(name, event):
    flag = event['flag']
    if name in INTERIORS:
        # Use each building's normal public layout. Omit cutscene starts,
        # decoration slots, invisible script triggers and buried trainers.
        if flag.startswith('FLAG_HIDE_') and flag not in VISIBLE_INTERIOR_FLAGS:return None
        if event['movement_type']=='MOVEMENT_TYPE_INVISIBLE' or event['graphics_id'].startswith('OBJ_EVENT_GFX_VAR_'):return None
        if name.startswith('LavaridgeTown_Gym') and event['trainer_type']!='TRAINER_TYPE_NONE':return None
        if (name,event['x'],event['y']) in {('SlateportCity_SternsShipyard_2F',10,7),('RustboroCity_Flat1_2F',9,5)}:return None
    # Use the cleared volcano. The two versions of Groudon at (16,17)
    # are mutually exclusive cutscene props on solid lava.
    if name == 'MagmaHideout_4F' and event['graphics_id'].startswith('OBJ_EVENT_GFX_GROUDON'):
        return None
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
