"""Compile the library's native sprite sheet from local maps and Emerald artwork."""
import csv
import json
import sys
from pathlib import Path
from PIL import Image
from cache import cache

# The first column is the backdrop, followed by trainer, item or species sprites.
# A dash uses a plain studio backdrop for bonus tracks without an atlas location.
SCENES = """
1-01 Route101 lotad wingull
1-02 Route110 @may @brendan
1-03 SkyPillar_Top rayquaza
1-04 LittlerootTown_ProfessorBirchsLab treecko torchic mudkip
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
1-18 Route104 @lass marill
1-19 Route102 +rare_candy
1-20 PetalburgCity
1-21 PetalburgCity ralts @wally
1-22 Route104
1-23 PetalburgWoods
1-24 MagmaHideout_1F @magma_grunt_m
1-25 MtChimney-Peak @aqua_grunt_f @magma_grunt_m
1-26 AquaHideout_1F mightyena golbat
1-27 RustboroCity
1-28 RustboroCity_PokemonSchool @school_kid_f
1-29 Route104 mr_briney peeko
1-30 DewfordTown
1-31 Route109 @tuber_f
1-32 SlateportCity
1-33 SlateportCity_OceanicMuseum_1F
1-34 Route110
1-35 Route110 +mach_bike
1-36 MauvilleCity_GameCorner
1-37 MauvilleCity_GameCorner +amulet_coin
1-38 MauvilleCity_GameCorner +coin_case
1-39 MauvilleCity_GameCorner pikachu
1-40 MauvilleCity_GameCorner +amulet_coin +amulet_coin +amulet_coin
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
1-52 MauvilleCity_Gym @leader_wattson
1-53 RustboroCity_Gym +tm
1-54 Route105 wailmer
2-01 Route119
2-02 FortreeCity
2-03 Route120
2-04 Route118 @interviewer magnemite
2-05 SafariZone
2-06 Route121 @gentleman
2-07 LilycoveCity
2-08 LilycoveCity_LilycoveMuseum_1F @lady
2-09 LilycoveCity_MoveDeletersHouse
2-10 LittlerootTown_BrendansHouse_2F @brendan
2-11 Route110 @brendan_rs @may_rs
2-12 Route102 ralts kirlia
2-13 Route102 gardevoir
2-14 OldaleTown_Mart
2-15 MtPyre-Peak(2) duskull
2-16 Route120 @psychic_m
2-17 MtPyre-Peak(1) @hex_maniac
2-18 MtPyre-Peak(1)
2-19 AquaHideout_1F
2-20 Route104 +poke_ball
2-21 AquaHideout_B1F @aqua_grunt_m
2-22 SeafloorCavern_Room9 @magma_leader_maxie @aqua_leader_archie
2-23 SootopolisCity groudon kyogre
2-24 TerraCave_End groudon
2-25 MarineCave_End kyogre
2-26 Underwater_Route126 clamperl chinchou
2-27 SootopolisCity
2-28 CaveOfOrigin_1F groudon
2-29 CaveOfOrigin_B1F kyogre groudon
2-30 Route124 @swimmer_f
2-31 EverGrandeCity
2-32 Route123 +oran_berry +cheri_berry +pecha_berry
2-33 LilycoveCity_ContestLobby
2-34 LilycoveCity_ContestLobby skitty
2-35 LilycoveCity_ContestLobby +contest_pass
2-36 LilycoveCity_LilycoveMuseum_1F milotic
2-37 SealedChamber_InnerRoom relicanth wailord
2-38 AncientTomb regirock regice registeel
2-39 Route110_TrickHouseEntrance
2-40 AbandonedShip_Corridors_1F +dive_ball
2-41 BattleFrontier_BattleTowerLobby @salon_maiden_anabel
2-42 VictoryRoad_1F @wally gardevoir
2-43 VictoryRoad_1F @cooltrainer_f
2-44 EverGrandeCity @elite_four_sidney @elite_four_phoebe @elite_four_glacia @elite_four_drake
2-45 EverGrandeCity @elite_four_drake salamence
2-46 MeteorFalls_StevensCave @steven
2-47 EverGrandeCity @steven metagross
2-48 EverGrandeCity @champion_wallace milotic
2-49 EverGrandeCity treecko torchic mudkip
2-50 EverGrandeCity sceptile blaziken swampert
2-51 Route101 @may_rs +acro_bike
2-52 LittlerootTown latias latios
2-53 Route110_TrickHouseEntrance kecleon
2-54 SlateportCity wailmer wingull
2-55 GraniteCave_StevensRoom @steven beldum
3-01 MauvilleCity +poke_nav
3-02 SootopolisCity castform/rainy castform/normal castform/sunny
3-03 SkyPillar(Exterior) rayquaza
3-04 BattleFrontier
3-05 BattleFrontier_BattleTowerLobby
3-06 BattleFrontier_BattleFactoryLobby @factory_head_noland
3-07 BattleFrontier_BattleArenaLobby @arena_tycoon_greta
3-08 BattleFrontier_BattleDomeLobby
3-09 BattleFrontier_BattleDomeLobby @dome_ace_tucker
3-10 BattleFrontier_BattlePikeLobby @pike_queen_lucy
3-11 BattleFrontier_BattlePalaceLobby @palace_maven_spenser
3-12 BattleFrontier_BattlePyramidLobby regirock
3-13 BattleFrontier_BattlePyramidLobby @pyramid_king_brandon
3-14 BattleFrontier_ExchangeServiceCorner +rare_candy
3-15 BattleFrontier @arena_tycoon_greta @pike_queen_lucy @factory_head_noland
3-16 BattleFrontier_RankingHall @salon_maiden_anabel @dome_ace_tucker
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
        image=graphics/'items/icons'/f'{key[1:]}.png'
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
links={}
for key,(place,keys) in scenes.items():
    if place!='-' and not (cache/'maps'/(place+'.png')).is_file():
        raise FileNotFoundError(place)
    links[key]=[place,[sprites[k] for k in keys]]
assert len(set(map(str,links.values())))==len(tracks)
sheet.save(out/'covers.png')
(out/'covers.json').write_text(json.dumps(links))
print(len(links),'distinct library scenes,',len(sprites),'native sprites')
