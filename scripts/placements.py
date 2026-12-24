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

# Static snapshots of Emerald scenes. Several actors spawn on the same tile.
# Use their scripts' entrance paths, before the departure movements.
STORY_STOPS = {
    'LOCALID_WEATHER_INSTITUTE_2F_SCIENTIST': (1, 6),
    "LOCALID_SPACE_CENTER_1F_OLD_MAN": (1, 6),
    "LOCALID_SPACE_CENTER_1F_STAIR_GRUNT": (12, 2),
    'LOCALID_METEOR_FALLS_MAGMA_GRUNT_1': (14, 20),
    'LOCALID_OCEANIC_MUSEUM_2F_ARCHIE': (10, 6),
    'LOCALID_OCEANIC_MUSEUM_2F_GRUNT_1': (10, 5),
    'LOCALID_OCEANIC_MUSEUM_2F_GRUNT_2': (9, 7),
    'LOCALID_METEOR_FALLS_ARCHIE': (12, 20),
    'LOCALID_METEOR_FALLS_AQUA_GRUNT_1': (11, 20),
    'LOCALID_METEOR_FALLS_AQUA_GRUNT_2': (11, 21),
    'LOCALID_SEAFLOOR_CAVERN_ARCHIE': (15, 42),
    'LOCALID_SEAFLOOR_CAVERN_MAXIE': (14, 42),
    'LOCALID_SEAFLOOR_CAVERN_GRUNT_1': (12, 41),
    'LOCALID_SEAFLOOR_CAVERN_GRUNT_2': (12, 42),
    'LOCALID_BIRCHS_LAB_CYNDAQUIL_BALL': (8, 4),
    'LOCALID_BIRCHS_LAB_TOTODILE_BALL': (9, 4),
    'LOCALID_BIRCHS_LAB_CHIKORITA_BALL': (10, 4),
}
# Both fossils are choices in the game. The atlas shows one possible outcome.
GIFTS = {
    'LOCALID_MIRAGE_ROOT_FOSSIL': ('Root Fossil', 'Lileep'),
    'LOCALID_UNDERPASS_FOSSIL': ('Claw Fossil', 'Anorith'),
    'LOCALID_STEVENS_HOUSE_BALL': ('Beldum’s Poké Ball', 'Beldum'),
    **{'LOCALID_BIRCHS_LAB_'+mon.upper()+'_BALL': (mon+'’s Poké Ball', mon)
       for mon in ('Cyndaquil','Totodile','Chikorita')},
}

def story(name,event):
    if name.startswith('MtPyre'):return False
    k=event['graphics_id'][14:]
    return (k.startswith(('AQUA_MEMBER_', 'MAGMA_MEMBER_')) or
            k in ('ARCHIE','MAXIE','KECLEON','SUBMARINE_SHADOW') or
            event.get('local_id') in GIFTS or event['script'].endswith('_RivalsPokeBall') or
            event['flag'] in {
                'FLAG_HIDE_MOSSDEEP_CITY_STEVENS_HOUSE_STEVEN',
                'FLAG_HIDE_MOSSDEEP_CITY_SPACE_CENTER_2F_STEVEN',
                'FLAG_HIDE_SLATEPORT_CITY_OCEANIC_MUSEUM_2F_CAPTAIN_STERN',
                'FLAG_HIDE_SLATEPORT_CITY_HARBOR_CAPTAIN_STERN',
                'FLAG_HIDE_LILYCOVE_HARBOR_SSTIDAL',
                'FLAG_HIDE_METEOR_FALLS_1F_1R_COZMO',
                'FLAG_HIDE_BRINEYS_HOUSE_MR_BRINEY',
                'FLAG_HIDE_RUSTBORO_CITY_DEVON_EMPLOYEE_1',
                'FLAG_HIDE_ROUTE_116_DEVON_EMPLOYEE',
                'FLAG_HIDE_ROUTE_128_STEVEN',
                'FLAG_HIDE_SOOTOPOLIS_CITY_STEVEN',
                'FLAG_HIDE_SOOTOPOLIS_CITY_GROUDON',
                'FLAG_HIDE_SOOTOPOLIS_CITY_KYOGRE',
                'FLAG_HIDE_SOOTOPOLIS_CITY_RAYQUAZA',
                'FLAG_HIDE_SEAFLOOR_CAVERN_ROOM_9_KYOGRE_ASLEEP',
                'FLAG_HIDE_WEATHER_INSTITUTE_1F_WORKERS',
                'FLAG_HIDE_WEATHER_INSTITUTE_2F_WORKERS',
            } or (k=='WINGULL' and name in ('RusturfTunnel','Route104_MrBrineysHouse','FortreeCity_House4','MossdeepCity_House2')) or
            (name=='RusturfTunnel' and k in ('EXPERT_M','BLACK_BELT','WOMAN_2')))

def position(name, event):
    flag = event['flag']
    if event.get('local_id') in STORY_STOPS:return STORY_STOPS[event['local_id']]
    if name in INTERIORS and not story(name,event):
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
