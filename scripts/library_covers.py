"""Compile the library's native sprite sheet from local maps and Emerald artwork."""
import csv
import json
import sys
from pathlib import Path
from PIL import Image
from cache import cache
from cover_art import Artwork

# The first column is the backdrop, followed by trainer, item or species sprites.
# A dash uses a plain studio backdrop for bonus tracks without an atlas location.
SCENES = """
1-01 Route101 manectric torchic volbeat
1-02 SootopolisCity groudon rayquaza kyogre
1-03 SkyPillar_Top
1-04 LittlerootTown_ProfessorBirchsLab !birch lotad
1-05 LittlerootTown
1-06 LittlerootTown_ProfessorBirchsLab
1-07 LittlerootTown_MaysHouse_2F @may
1-08 Route101 zigzagoon
1-09 Route101 poochyena
1-10 Route101 torchic
1-11 Route101
1-12 OldaleTown
1-13 OldaleTown_PokemonCenter_1F
1-14 PetalburgCity_PokemonCenter_1F +poke_ball +poke_ball +poke_ball
1-15 Route102 @youngster
1-16 Route104 @lass
1-17 Route102 @youngster zigzagoon
1-18 Route104 @lass shroomish
1-19 Route102 +rare_candy
1-20 PetalburgCity
1-21 PetalburgCity ralts @wally
1-22 Route104
1-23 PetalburgWoods
1-24 MtChimney-Peak @magma_grunt_m
1-25 MtChimney-Peak @aqua_grunt_m @magma_grunt_f
1-26 AquaHideout_1F @aqua_grunt_m poochyena
1-27 RustboroCity
1-28 RustboroCity_PokemonSchool @school_kid_m
1-29 Route104 mr_briney peeko
1-30 DewfordTown
1-31 Route109 @tuber_f
1-32 SlateportCity
1-33 SlateportCity_OceanicMuseum_1F
1-34 Route110
1-35 Route110 !cycling
1-36 MauvilleCity_GameCorner
1-37 MauvilleCity_GameCorner !reel !reel !reel
1-38 MauvilleCity_GameCorner +coin_case
1-39 MauvilleCity_GameCorner pikachu
1-40 MauvilleCity_GameCorner !seven !seven !seven
1-41 VerdanturfTown
1-42 Route113 spinda
1-43 Route104 @twins
1-44 FallarborTown
1-45 Route112_CableCarStation
1-46 MtChimney-Peak
1-47 Route112 @hiker
1-48 Route111 trapinch
1-49 PetalburgCity_Gym @leader_norman
1-50 RustboroCity_Gym @leader_roxanne nosepass
1-51 DewfordTown_Gym @leader_brawly makuhita
1-52 MauvilleCity_Gym @leader_wattson !dynamo
1-53 RustboroCity_Gym @leader_roxanne +tm
1-54 Route105 !surf wailmer
2-01 Route119
2-02 FortreeCity
2-03 Route120
2-04 Route118 @interviewer magnemite loudred
2-05 SafariZone
2-06 Route121 @gentleman
2-07 LilycoveCity
2-08 LilycoveCity_LilycoveMuseum_1F !artist
2-09 LilycoveCity_MoveDeletersHouse
2-10 LittlerootTown_BrendansHouse_2F @brendan
2-11 Route110 @brendan @may
2-12 Route102 ralts kirlia
2-13 Route102 gardevoir
2-14 OldaleTown_Mart
2-15 MtPyre-Peak(1) duskull
2-16 Route110 @psychic_m
2-17 MtPyre-Peak(1) @hex_maniac
2-18 MtPyre-Peak(1)
2-19 AquaHideout_1F
2-20 Route104 +poke_ball
2-21 PetalburgWoods @aqua_grunt_m
2-22 SeafloorCavern_Room9 @aqua_leader_archie mightyena
2-23 SeafloorCavern_Room9 kyogre
2-24 Route114 groudon
2-25 Route105 kyogre
2-26 Underwater_Route126 clamperl !dive chinchou
2-27 SootopolisCity
2-28 CaveOfOrigin_B1F @champion_wallace
2-29 CaveOfOrigin_B1F kyogre groudon
2-30 Route124 @swimmer_f
2-31 EverGrandeCity
2-32 Route123 +pomeg_berry +grepa_berry +qualot_berry
2-33 LilycoveCity_ContestLobby
2-34 LilycoveCity_ContestLobby !judge skitty
2-35 LilycoveCity_ContestLobby skitty altaria bellossom milotic
2-36 LilycoveCity_ContestLobby milotic
2-37 SealedChamber_InnerRoom relicanth wailord
2-38 AncientTomb regirock regice registeel
2-39 Route110_TrickHouseEntrance
2-40 AbandonedShip_Corridors_1F +dive_ball
2-41 BattleFrontier_BattleTowerLobby
2-42 VictoryRoad_1F @wally gardevoir
2-43 VictoryRoad_1F @cooltrainer_f
2-44 EverGrandeCity_PokemonLeague_1F @elite_four_sidney @elite_four_phoebe @elite_four_glacia @elite_four_drake
2-45 EverGrandeCity_PokemonLeague_1F @elite_four_drake salamence
2-46 EverGrandeCity_PokemonLeague_1F @steven
2-47 EverGrandeCity_PokemonLeague_1F @steven metagross
2-48 EverGrandeCity_PokemonLeague_1F @champion_wallace milotic
2-49 EverGrandeCity_PokemonLeague_1F
2-50 EverGrandeCity_PokemonLeague_1F sceptile blaziken swampert
2-51 Route101 !credits_may latios
2-52 LittlerootTown
2-53 Route110_TrickHouseEntrance !trick_master
2-54 SlateportCity wailmer wingull
2-55 MossdeepCity_StevensHouse @steven beldum
3-01 RustboroCity +poke_nav
3-02 SootopolisCity castform/rainy castform/normal castform/sunny
3-03 SootopolisCity
3-04 BattleFrontier
3-05 BattleFrontier_BattleTowerLobby @salon_maiden_anabel
3-06 BattleFrontier_BattleFactoryLobby @factory_head_noland
3-07 BattleFrontier_BattleArenaLobby @arena_tycoon_greta
3-08 BattleFrontier_BattleDomeLobby
3-09 BattleFrontier_BattleDomeLobby @dome_ace_tucker
3-10 BattleFrontier_BattlePikeLobby @pike_queen_lucy
3-11 BattleFrontier_BattlePalaceLobby @palace_maven_spenser
3-12 BattleFrontier_BattlePyramidLobby
3-13 BattleFrontier_BattlePyramidLobby @pyramid_king_brandon regirock
3-14 BattleFrontier_ExchangeServiceCorner +protein
3-15 BattleFrontier @arena_tycoon_greta @pike_queen_lucy @factory_head_noland
3-16 BattleFrontier !symbol0 !symbol1 !symbol2 !symbol3 !symbol4 !symbol5 !symbol6
3-17 FarawayIsland_Interior mew
4-01 LittlerootTown treecko
4-02 - miltank tauros
4-03 - +poke_ball pichu +poke_ball
4-04 - pidgey rattata
4-05 - raikou entei suicune
4-06 - koffing houndour
4-07 LilycoveCity_ContestLobby chimecho
4-08 LilycoveCity_ContestLobby loudred exploud
4-09 LilycoveCity_ContestLobby porygon
4-10 LilycoveCity_ContestLobby whismur loudred exploud
"""

def sprite(key):
    if key.startswith('!'):return art.extra(key[1:])
    # Route104_MrBrineysHouse uses Expert M and Wingull. Frame zero faces the viewer.
    if key in ('mr_briney','peeko'):
        name='people-expert_m' if key=='mr_briney' else 'pokemon-wingull'
        strip=Image.open(cache/'sprites'/(name+'.png')).convert('RGBA')
        front=strip.crop((0,0,16,strip.height))
        return front.resize((32,front.height*2),Image.Resampling.NEAREST)

    if key=='+poke_nav':
        return Image.open(cache/'interface/nav.png').convert('RGBA')
    if key.startswith('@'):
        image=graphics/'trainers/front_pics'/f'{key[1:]}.png'
        palette=graphics/'trainers/palettes'/f'{key[1:]}.pal'
    elif key.startswith('+'):
        image=graphics/'items/icons'/('vitamin.png' if key=='+protein' else f'{key[1:]}.png')
        palette=graphics/'items/icon_palettes'/('rock_tm_hm.pal' if key=='+tm' else key[1:]+'.pal')
    else:
        image=graphics/'pokemon'/key/'front.png'
        palette=image.with_name('normal.pal')
    im=Image.open(image)
    if palette.exists():
        im.putpalette([int(v) for line in palette.read_text().splitlines()[3:] for v in line.split()])
    im.info['transparency']=0
    return im.convert('RGBA').crop((0,0,im.width,im.width))

graphics=Path(sys.argv[1])/'graphics'
art=Artwork(graphics.parent)
tracks=list(csv.DictReader(open('data/tracks.csv')))
scenes={id:(place,figures) for id,place,*figures in (line.split() for line in SCENES.strip().splitlines())}
assert set(scenes)=={t['archive_id'] for t in tracks}
out=cache/'interface'
# Keep sprites at their native resolution. The browser already has access to
# the original maps, so no intermediate downscaled map copies are necessary.
figures=sorted({key for _,keys in scenes.values() for key in keys})
sheet=Image.new('RGBA',(64*12,64*((len(figures)+11)//12)))
sprites={}
for i,key in enumerate(figures):
    im=sprite(key)
    im=im.crop(im.getbbox())
    assert max(im.size)<=64,key
    x,y=i%12*64,i//12*64
    sheet.paste(im,(x,y))
    sprites[key]=[x,y,*im.size]
# The route in SCENES remains the live atlas link. A plate can show a
# specific floor, cutscene or screen that isn't navigable on the map.
PLATES = {
    '1-01':'intro', '1-03':'title','1-45':'cable',
    '2-12':'evolution','2-13':'evolved','2-15':'MtPyre_4F','2-17':'MtPyre_5F',
    '2-24':'drought','2-25':'rain',
    '2-34':'audience','2-35':'results','2-36':'winner',
    '2-40':'AbandonedShip_Rooms2_B1F',
    '2-44':'EverGrandeCity_SidneysRoom','2-45':'EverGrandeCity_DrakesRoom',
    '2-46':'EverGrandeCity_ChampionsRoom','2-47':'EverGrandeCity_ChampionsRoom',
    '2-48':'EverGrandeCity_ChampionsRoom','2-49':'EverGrandeCity_HallOfFame',
    '2-50':'hall','2-51':'credits','2-52':'end',
    '3-03':'charge','3-09':'BattleFrontier_BattleDomeBattleRoom',
    '3-13':'BattleFrontier_BattlePyramidTop','3-16':'BattleFrontier_BattleArenaBattleRoom',
    **{f'4-{i:02}':'audience' for i in range(7,11)}
}

original=sheet
sheet=Image.new('RGBA',(768,original.height+144*((len(PLATES)+1)//2)))
sheet.paste(original,(0,0))
links={}
for key,(place,keys) in scenes.items():
    if place!='-' and not (cache/'maps'/(place+'.png')).is_file():
        raise FileNotFoundError(place)
    links[key]=[place,[sprites[k] for k in keys]]
    if key in PLATES:
        im=art.plate(PLATES[key],cache/'maps'/(place+'.png'))
        assert 0<im.width<=320 and 0<im.height<=144
        i=list(PLATES).index(key)
        x,y=i%2*384,original.height+i//2*144
        sheet.paste(im,(x,y))
        links[key].append([x,y,*im.size])
assert len(set(map(str,links.values())))==len(tracks)
sheet.save(out/'covers.png')
(out/'covers.json').write_text(json.dumps(links))
print(len(links),'distinct library scenes,',len(sprites),'native sprites')
