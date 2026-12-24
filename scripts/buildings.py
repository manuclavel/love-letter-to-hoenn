"""Entrance locations come from map warps. Bounds are measured in field
metatiles from the leftmost door, including the roof but excluding the path."""
import re

# (display name, tiles to left, width, height)
FRONTS = {
    'Gym': ('Gym',3,6,5),
    'Mart': ('Poké Mart',1,4,4),
    'PokemonCenter': ('Pokémon Center',1,4,4),
    'MaysHouse': ('May’s House',1,5,5),
    'BrendansHouse': ('Brendan’s House',3,5,5),
    'ProfessorBirchsLab': ('Professor Birch’s Lab',4,7,5),
    'TrickHouseEntrance': ('Trick House',2,5,6),
    'SeasideCyclingRoadNorthEntrance': ('Cycling Road North Gate',1,6,5),
    'SeasideCyclingRoadSouthEntrance': ('Cycling Road South Gate',1,6,5),
    'WallysHouse': ('Wally’s House',2,5,4),
    'BikeShop': ('Rydel’s Cycles',1,5,4),
    'GameCorner': ('Mauville Game Corner',3,7,4),
    'MossdeepCity_GameCorner': ('Mossdeep Game Corner',2,5,4),
    'SternsShipyard': ('Stern’s Shipyard',2,8,7),
    'BattleTentLobby': ('Battle Tent',2,5,5),
    'PokemonFanClub': ('Pokémon Fan Club',2,5,5),
    'OceanicMuseum': ('Oceanic Museum',2,6,4),
    'NameRatersHouse': ('Name Rater’s House',1,4,4),
    'Harbor': ('Harbor',3,7,6),
    'MrBrineysHouse': ('Mr. Briney’s Cottage',2,5,4),
    'PrettyPetalFlowerShop': ('Pretty Petal Flower Shop',2,6,4),
    'WinstrateFamilysHouse': ('Winstrate Family’s House',2,5,5),
    'OldLadysRestStop': ('Old Lady’s Rest Stop',1,4,4),
    'PokemonDayCare': ('Pokémon Day Care',1,4,4),
    'SeashoreHouse': ('Seashore House',2,5,4),
    'Flat1': ('Rustboro Apartments',4,9,6),
    'Flat2': ('Rustboro Apartments',2,7,8),
    'PokemonSchool': ('Pokémon Trainers’ School',3,7,5),
    'DevonCorp': ('Devon Corporation',4,10,8),
    'CuttersHouse': ('Cutter’s House',2,5,5),
    'GlassWorkshop': ('Glass Workshop',1,4,4),
    'CableCarStation': ('Cable Car Station',1,5,5),
    'WandasHouse': ('Wanda’s House',2,5,4),
    'FriendshipRatersHouse': ('Friendship Rater’s House',1,4,4),
    'WeatherInstitute': ('Weather Institute',5,10,7),
    'BerryMastersHouse': ('Berry Master’s House',1,4,4),
    'TunnelersRestHouse': ('Tunneler’s Rest House',2,5,4),
    'CozmosHouse': ('Professor Cozmo’s House',1,4,5),
    'MoveRelearnersHouse': ('Move Reminder’s House',1,4,4),
    'HerbShop': ('Herb Shop',1,4,4),
    'DecorationShop': ('Decoration Shop',1,3,3),
    'FossilManiacsHouse': ('Fossil Maniac’s House',1,4,4),
    'LanettesHouse': ('Lanette’s House',2,5,4),
    'Hall': ('Dewford Hall',2,5,4),
    'SafariZoneEntrance': ('Safari Zone Gate',2,5,5),
    'DepartmentStore': ('Lilycove Department Store',4,9,3),
    'CoveLilyMotel': ('Cove Lily Motel',1,6,5),
    'LilycoveMuseum': ('Lilycove Museum',4,10,5),
    'ContestLobby': ('Pokémon Contest Hall',3,7,6),
    'PokemonTrainerFanClub': ('Pokémon Trainer Fan Club',2,5,4),
    'MoveDeletersHouse': ('Move Deleter’s House',1,4,4),
    'DivingTreasureHuntersHouse': ('Diving Treasure Hunter’s House',1,4,4),
    'StevensHouse': ('Steven’s House',1,4,4),
    'SpaceCenter': ('Mossdeep Space Center',4,9,9),
    'PokemonLeague': ('Pokémon League',5,11,8),
    'LotadAndSeedotHouse': ('Lotad and Seedot House',1,3,4),
    'MysteryEventsHouse': ('Mystery Events House',1,3,4),
    'AlteringCave': ('Altering Cave',1,3,2),
    'VictoryRoad': ('Victory Road',1,3,2),
    'MirageTower': ('Mirage Tower',1,3,7),
    'BattleTowerLobby': ('Battle Tower',8,17,18),
    'BattleArenaLobby': ('Battle Arena',6,13,9),
    'BattlePalaceLobby': ('Battle Palace',5,11,7),
    'BattlePyramidLobby': ('Battle Pyramid',7,15,11),
    'BattleDomeLobby': ('Battle Dome',6,13,14),
    'BattleFactoryLobby': ('Battle Factory',7,15,9),
    'BattlePikeLobby': ('Battle Pike',1,3,7),
    'RankingHall': ('Ranking Hall',3,7,5),
    'ExchangeServiceCorner': ('Exchange Service Corner',3,7,5),
    'ScottsHouse': ('Scott’s House',1,3,4),
    'ReceptionGate': ('Battle Frontier Reception',3,7,5),
    'CaveOfOrigin': ('Cave of Origin',1,3,2),
}
# Main doors only. These secondary warps are on the pier or in the hot spring.
SKIP={('SlateportCity',40,7),('LavaridgeTown',9,2)}
CAVES={'MirageTower','AlteringCave','VictoryRoad','CaveOfOrigin'}
FLOORS={
    'MirageTower_1F':['2F','3F','4F'],
    'VictoryRoad_1F':['B1F','B2F'], 'CaveOfOrigin_Entrance':['1F','B1F'],
    'LavaridgeTown_Gym_1F':['B1F'], 'SootopolisCity_Gym_1F':['B1F'],
    'RustboroCity_DevonCorp_1F':['2F','3F'], 'RustboroCity_Flat2_1F':['2F','3F'],
    'LilycoveCity_DepartmentStore_1F':['2F','3F','4F','5F'],
}
for place in ('LittlerootTown_MaysHouse','LittlerootTown_BrendansHouse',
              'SlateportCity_SternsShipyard','SlateportCity_OceanicMuseum','RustboroCity_Flat1',
              'Route119_WeatherInstitute','LilycoveCity_LilycoveMuseum','LilycoveCity_CoveLilyMotel',
              'MossdeepCity_SpaceCenter'):
    FLOORS[place+'_1F']=['2F']

def front(town,kind):
    if kind.startswith('Lounge'):
        if kind in ('Lounge2','Lounge5'):return 'Battle Frontier Lounge',1,6,4
        return 'Battle Frontier Lounge',1,3,4
    if re.fullmatch(r'House\d?',kind):
        if town=='FortreeCity':return 'Tree House',1,3,3
        if town=='PacifidlogTown':return 'Floating House',1,3,4
        if town=='SootopolisCity':return 'House',1,3,5 if kind in ('House1','House3','House4') else 4
        if town=='RustboroCity':return 'House',2,5,5
        if town=='Route110' or (town,kind) in {('PetalburgCity','House2'),('MauvilleCity','House1')}:
            return 'House',1,5,4
        return 'House',1,4,4
    return FRONTS.get(town+'_'+kind,FRONTS.get(kind))

def buildings(areas,source):
    maps={m['name']:m for m in source.values()}
    buildings={}
    parts=[(a['file'],a['file'],0) for a in areas]
    parts.extend([('BattleFrontier','BattleFrontier_OutsideWest',0),
                  ('BattleFrontier','BattleFrontier_OutsideEast',56)])
    for town,layout,offset in parts:
        for warp in maps[layout]['warp_events']:
            x,y=warp['x']+offset,warp['y']
            if town=='BattleFrontier' and y==61:continue
            if (town,x,y) in SKIP:continue
            # Lounge 9's unused warp sits under a flower bed. The
            # exterior has no door to click at that coordinate.
            if warp['dest_map']=='MAP_BATTLE_FRONTIER_LOUNGE9':continue
            room=source[warp['dest_map']]['name']
            stem=re.sub('_(1F|Entrance)$','',room)
            kind=stem.removeprefix(town+'_')
            bounds=front(town,kind)
            if not bounds:continue
            label,left,w,h=bounds
            if kind in ('Gym','Harbor','BattleTentLobby'):
                label=town.removesuffix('Town').removesuffix('City')+' '+label
            if room in buildings:
                if kind=='VictoryRoad':
                    buildings[room]['doors'].append([x,y])
                else:
                    buildings[room]['doors'][0][0]=min(buildings[room]['doors'][0][0],x)
                continue
            floors=FLOORS.get(room,[])
            rooms=[room]+[stem+'_'+floor for floor in floors]
            if kind=='FossilManiacsHouse':
                rooms.extend(['Route114_FossilManiacsTunnel','DesertUnderpass'])
            buildings[room]=dict(town=town,label=label,doors=[[x,y]],bounds=[left,w,h],rooms=rooms,
                                 cave=kind in CAVES)
    return list(buildings.values())
