"""Resolve outdoor character labels and conversations before maps are stitched."""
import re
from functools import lru_cache


# Dialogue, map scripts and local IDs distinguish people who reuse one sprite.
# These roles describe the interaction when the character has no given name.
EVENT_ROLES = {
    'OldaleTown_EventScript_FootprintsMan': 'Man Studying Footprints',
    'PetalburgCity_EventScript_WallysMom': "Wally's Mom",
    'PetalburgCity_EventScript_GymBoy': 'Gym Guide',
    'MauvilleCity_EventScript_WallysUncle': "Wally's Uncle",
    'MauvilleCity_EventScript_RolloutTutor': 'Rollout Tutor',
    'SlateportCity_EventScript_Gabby': 'Reporter Gabby',
    'SlateportCity_EventScript_Ty': 'Cameraman Ty',
    'SlateportCity_EventScript_CaptStern': 'Captain Stern',
    'SlateportCity_EventScript_DecorClerk': 'Decoration Clerk',
    'SlateportCity_EventScript_DollClerk': 'Doll Clerk',
    'SlateportCity_EventScript_EffortRibbonWoman': 'Effort Ribbon Lady',
    'SlateportCity_EventScript_PowerTMClerk': 'TM Clerk',
    'SlateportCity_EventScript_EnergyGuru': 'Energy Guru',
    'SlateportCity_EventScript_BerryPowderClerk': 'Berry Powder Clerk',
    'Route104_EventScript_WhiteHerbFlorist': 'Florist',
    'Route104_EventScript_ExpertF': 'Chesto Berry Lady',
    'Route104_EventScript_Boy2': 'Bullet Seed Boy',
    'PetalburgWoods_EventScript_Girl': 'Miracle Seed Girl',
    'Route109_EventScript_SeashoreHouseGirl': 'Seashore House Girl',
    'Route109_EventScript_SandCastleBoy': 'Sandcastle Boy',
    'Route109_EventScript_SoftSandGirl': 'Soft Sand Girl',
    'Route110_EventScript_ChallengeGuy': 'Cycling Road Timekeeper',
    'Route111_EventScript_SecretPowerMan': 'Secret Power Man',
    'Route111_EventScript_Girl': 'Berry Grower',
    'Route114_EventScript_Man': 'Berry Collector',
    'Route114_EventScript_RoarGentleman': 'Roar Gentleman',
    'Route116_EventScript_WandasBoyfriend': "Wanda's Boyfriend",
    'Route116_EventScript_GlassesMan': 'Man Looking for Glasses',
    'Route116_EventScript_DevonEmployee': 'Devon Employee',
    'Route117_EventScript_DaycareMan': 'Day Care Man',
    'Route117_EventScript_Woman': 'Gardener',
    'Route118_EventScript_GoodRodFisherman': 'Good Rod Fisherman',
    'Route120_EventScript_BerryBeauty': 'Berry Grower',
    'Route123_EventScript_GigaDrainGirl': 'Giga Drain Girl',
    'DewfordTown_EventScript_OldRodFisherman': 'Old Rod Fisherman',
    'DewfordTown_EventScript_TrendyPhraseBoy': 'Trendy Phrase Boy',
    'LavaridgeTown_EventScript_EggWoman': 'Egg Lady',
    'LilycoveCity_EventScript_Man2': 'Art Dealer',
    'LilycoveCity_EventScript_BerryGentleman': 'Berry Gentleman',
    'LilycoveCity_EventScript_WailmerTrainerGrunt': 'Team Aqua Wailmer Trainer',
    'MossdeepCity_EventScript_KingsRockBoy': "King's Rock Boy",
    'MossdeepCity_EventScript_DynamicPunchTutor': 'DynamicPunch Tutor',
    'SootopolisCity_EventScript_Kiri': 'Kiri',
    'SootopolisCity_EventScript_CaveOfOriginExpert': 'Cave of Origin Guard',
    'BattleFrontier_OutsideWest_EventScript_FerryAttendant': 'Ferry Attendant',
    'BattleFrontier_OutsideWest_EventScript_Maniac1': 'Battle Factory Challenger',
    'BattleFrontier_OutsideWest_EventScript_Maniac2': 'Battle Factory Challenger',
    'SafariZone_South_EventScript_ExitAttendant': 'Safari Zone Attendant',
    'SafariZone_South_EventScript_ConstructionWorker1': 'Construction Worker',
    'SafariZone_South_EventScript_ConstructionWorker2': 'Construction Worker',
    'SafariZone_Southeast_EventScript_ExpansionZoneAttendant': 'Safari Zone Attendant',
    'MtChimney_EventScript_LavaCookieLady': 'Lava Cookie Lady',
    'MtPyre_Summit_EventScript_OldMan': 'Orb Keeper',
    'MtPyre_Summit_EventScript_OldLady': 'Orb Keeper',
    'SouthernIsland_Exterior_EventScript_Sailor': 'S.S. Tidal Sailor',
    'FarawayIsland_Entrance_EventScript_Sailor': 'S.S. Tidal Sailor',
}

# For unnamed residents, retain the role but drop sheet variants such as BOY_2.
ROLES = {
    'AQUA_MEMBER': 'Team Aqua Grunt', 'MAGMA_MEMBER': 'Team Magma Grunt',
    'PROF_BIRCH': 'Professor Birch', 'GAMEBOY_KID': 'Game Boy Kid',
    'MART_EMPLOYEE': 'Pokémon Mart Clerk', 'POKEFAN': 'Pokéfan',
    'FAT_MAN': 'Man', 'MANIAC': 'Man', 'TWIN': 'Girl',
    'EXPERT_M': 'Old Man', 'EXPERT_F': 'Old Woman',
    'CYCLING_TRIATHLETE': 'Cyclist', 'RUNNING_TRIATHLETE': 'Triathlete',
    'HOT_SPRINGS_OLD_WOMAN': 'Hot Spring Bather',
}

# These characters also appear outside their battle scripts.
LEADERS = {'ARCHIE': 'TRAINER_ARCHIE', 'MAXIE': 'TRAINER_MAXIE_MT_CHIMNEY',
           'WATTSON': 'TRAINER_WATTSON_1'}

# These challenges branch through story scripts. The first text argument of
# trainerbattle_no_intro is the *defeat* line, so follow the earlier msgbox.
CHALLENGES = {
    'MossdeepCity_SpaceCenter_1F_EventScript_Grunt2': 'MossdeepCity_SpaceCenter_1F_Text_Grunt2Intro',
    'Route111_EventScript_Victor': 'Route111_Text_BattleOurFamily',
    'MtChimney_EventScript_Maxie': 'MtChimney_Text_MaxieIntro',
    'JaggedPass_EventScript_MagmaHideoutGuard': 'JaggedPass_Text_GruntIntro',
    'MauvilleCity_EventScript_Wally': 'MauvilleCity_Text_WallyWillYouBattleMe',
    'Route103_EventScript_Rival': 'Route103_Text_MayLetsBattle',
    'Route104_EventScript_Rival': 'Route104_Text_MayLetsBattle',
    'RustboroCity_EventScript_Rival': 'RustboroCity_Text_MayWantToBattle',
    'LilycoveCity_EventScript_Rival': 'LilycoveCity_Text_MayShoppingLetsBattle',
    'LOCALID_ROUTE110_RIVAL': 'Route110_Text_MayLetsBattle',
    'LOCALID_ROUTE119_RIVAL': 'Route119_Text_MayIntro',
    'LOCALID_PETALBURG_WOODS_GRUNT': 'PetalburgWoods_Text_NoOneCrossesTeamAqua',
}


# Most conversations open with a direct msgbox. These events branch to a
# different script or have several speakers. Pick the first encounter, stop at
# questions and omit system messages such as "received item".
CONVERSATIONS = {
    'TrainerHill_Roof_EventScript_Owner': ('TrainerHill_Roof_Text_YouFinallyCameBravo',),
    'LittlerootTown_EventScript_Mom': ('LittlerootTown_Text_WearTheseRunningShoes',
        'LittlerootTown_Text_ExplainRunningShoes', 'LittlerootTown_Text_ComeHomeIfAnythingHappens'),
    'ProfBirch_EventScript_RatePokedexOrRegister': ('gBirchDexRatingText_AreYouCurious',),
    'OldaleTown_EventScript_Rival': ('OldaleTown_Text_MayLetsGoBack',),
    'Route109_EventScript_MrBriney': ('Route109_Text_BrineySailToDewfordQuestion',),
    'Route110_EventScript_ChallengeGuy': ('Route110_Text_RatedForNumberOfCollisions',),
    'Route114_EventScript_RoarGentleman': ('Route114_Text_AllMyMonDoesIsRoarTakeThis', 'Route114_Text_ExplainRoar'),
    'SlateportCity_EventScript_EffortRibbonWoman': ('SlateportCity_Text_OhYourPokemon',
        'SlateportCity_Text_GoForItLittleHarder'),
    'SlateportCity_EventScript_AquaGrunt9': ('SlateportCity_Text_WhatDoYouWant',
        'SlateportCity_Text_IllReadSignForYou', 'SlateportCity_Text_SaysSomethingLikeSeaIsEndless'),
    'LilycoveCity_EventScript_WailmerTrainerGrunt': ('LilycoveCity_Text_WailmerLeapOutOfWater',
        'LilycoveCity_Text_GetLostMessingUpTraining'),
    'SootopolisCity_EventScript_Kiri': ('SootopolisCity_Text_NameIsKiriHaveOneOfThese',),
    'SootopolisCity_EventScript_NinjaBoy': ('SootopolisCity_Text_WonderWhatWorldIsLike',),
    'SootopolisCity_EventScript_Boy1': ('SootopolisCity_Text_PhysicallyFitLivingHere',),
    'SootopolisCity_EventScript_BlackBelt': ('SootopolisCity_Text_GoRedAndBlueMon',
        'SootopolisCity_Text_DoYouKnowMonNames'),
    'SootopolisCity_EventScript_Steven': ('SootopolisCity_Text_InvolvedWithCrisisComeWithMe',),
    'BattleFrontier_OutsideWest_EventScript_Maniac1': ('BattleFrontier_OutsideWest_Text_SureWeCanChallengeWithNoMons',),
    'BattleFrontier_OutsideWest_EventScript_Maniac2': ('BattleFrontier_OutsideWest_Text_BigGuySaidIllLendYouMons',),
    'MtChimney_EventScript_Archie': ('MtChimney_Text_ArchieGoStopTeamMagma',),
    'SkyPillar_Outside_EventScript_Wallace': ('SkyPillar_Outside_Text_OpenedDoorToSkyPillar',),
}

# Scripted appearances with no talk button. A local ID identifies the speaker
# even when the object script is 0x0 or several actors share one script.
SCENES = {
    'LOCALID_LITTLEROOT_BIRCH': ('LittlerootTown_Text_BirchSomethingToShowYouAtLab',),
    'LOCALID_ROUTE101_BIRCH': ('Route101_Text_HelpMe', 'Route101_Text_PleaseHelp'),
    'LOCALID_ROUTE110_BIRCH': ('Route110_Text_ImagineSeeingYouHere',
        'Route110_Text_HeardYouInstallMatchCall', 'Route110_Text_KeepAnEyeOutForRival'),
    'LOCALID_ROUTE110_RIVAL_ON_BIKE': ('Route110_Text_MayExplainItemfinder',),
    'LOCALID_PETALBURG_WALLY': ('Route102_Text_WatchMeCatchPokemon',),
    'LOCALID_PETALBURG_SCOTT': ('PetalburgCity_Text_AreYouATrainer',
        'PetalburgCity_Text_WellMaybeNot', 'PetalburgCity_Text_ImLookingForTalentedTrainers'),
    'LOCALID_MAUVILLE_SCOTT': ('MauvilleCity_Text_ScottYouDidntHoldBack',),
    'LOCALID_SLATEPORT_SCOTT': ('SlateportCity_Text_YouDroveTeamAquaAway',),
    'LOCALID_ROUTE112_GRUNT_1': ('Route112_Text_LeaderGoingToAwakenThing',
        'Route112_Text_OhThatsWhyCrewWentToFallarbor'),
    'LOCALID_ROUTE112_GRUNT_2': ('Route112_Text_YeahWeNeedMeteorite',
        'Route112_Text_CantLetAnyonePassUntilTheyreBack'),
    'LOCALID_ROUTE118_STEVEN': ('Route118_Text_StevenQuestions',),
    'LOCALID_RUSTBORO_GRUNT': ('RustboroCity_Text_OutOfTheWay',),
    'LOCALID_RUSTBORO_SCIENTIST': ('RustboroCity_Text_DevelopedNewPokenavFeature',),
    'LOCALID_ROUTE119_RIVAL_ON_BIKE': ('Route119_Text_MayExplainFly',),
    'LOCALID_ROUTE119_SCOTT': ('Route119_Text_ScottWayToGoBeSeeingYou',),
    'LOCALID_LAVARIDGE_RIVAL': ('LavaridgeTown_Text_MayNiceBadgesTakeThis',
        'LavaridgeTown_Text_MayExplainGoGogglesChallengeDad'),
    'LOCALID_LAVARIDGE_RIVAL_ON_BIKE': ('LavaridgeTown_Text_MayExplainGoGogglesChallengeDad',),
    'LOCALID_ROUTE121_GRUNT_2': ('Route121_Text_OkayMoveOutToMtPyre',),
    'LOCALID_ROUTE128_STEVEN': ('Route128_Text_StevenWhatIsHappening',),
    'LOCALID_ROUTE128_ARCHIE': ('Route128_Text_ArchieWhatHappened',),
    'LOCALID_ROUTE128_MAXIE': ('Route128_Text_MaxieDoYouUnderstandNow',),
    'LOCALID_PETALBURG_WOODS_DEVON_EMPLOYEE': ('PetalburgWoods_Text_HaveYouSeenShroomish',),
    'LOCALID_MT_PYRE_SUMMIT_ARCHIE': ('MtPyre_Summit_Text_ArchieWeGotTheOrbLetsGo',),
    'LOCALID_MT_PYRE_SUMMIT_MAXIE': ('MtPyre_Summit_Text_MaxieSilence',),
}

# No save file is attached to the atlas. Use a starter without the ribbon and
# a valid pair from Dewford's Easy Chat Conditions and Hobbies groups.
SAVE_WORDS = {
    'SlateportCity_Text_OhYourPokemon': 'TREECKO',
    'DewfordTown_Text_XIsTheBiggestHappeningThingRight': 'GOOD MUSIC',
}


def blocks(path):
    return re.findall(r'^(\w+)::?[^\n]*\n(.*?)(?=^\w+:|\Z)', path.read_text(), re.M | re.S)


def dialogue(text):
    # Match the May-rival atlas. English {KUN} expands to an empty string.
    text = text.replace('{PLAYER}', 'BRENDAN').replace('{KUN}', '').replace('{RIVAL}', 'MAY')
    text = text.replace('{POKEBLOCK}', 'POKéBLOCK')
    if not text.endswith('$') or '{' in text:
        raise ValueError(f'Unexpected character text: {text!r}')
    screens = []
    for page in text[:-1].split(r'\p'):
        # \n adds a line, \l scrolls the lower line up, \p clears the box.
        lines = []
        for part in page.split(r'\l'):
            lines = lines[-1:] + part.split(r'\n')
            screen = '\n'.join(lines)
            if len(lines) > 2 or not screen or '\\' in screen or '$' in screen:
                raise ValueError(f'Invalid dialogue screen: {screen!r}')
            screens.append(screen)
    return screens


class NpcNames:
    def __init__(self, root):
        self.root = root
        self.intros = {}
        self.greetings = {}
        self.text = {}
        for path in ('text/trainers.inc', 'text/tv.inc', 'text/shoal_cave.inc',
                     'maps/TrainerHill_Entrance/scripts.inc', 'scripts/gabby_and_ty.inc',
                     'scripts/day_care.inc', 'scripts/move_tutors.inc', 'text/move_tutors.inc',
                     'scripts/secret_power_tm.inc', 'scripts/safari_zone.inc', 'text/pokedex_rating.inc',
                     'text/mart_clerk.inc', 'text/berries.inc', 'text/event_ticket_1.inc',
                     'text/event_ticket_2.inc', 'maps/BattleFrontier_BattleDomeLobby/scripts.inc'):
            self.read_scripts(root / 'data' / path)
        # Neighboring maps share scripts. Load these independently of atlas order.
        self.battles('Route102')
        self.battles('SafariZone_South')
        data = root / 'src/data'
        classes = dict(re.findall(
            r'\[TRAINER_CLASS_(\w+)\]\s*=\s*_\("([^"]+)"\)',
            (data / 'text/trainer_class_names.h').read_text()))
        self.trainers = {}
        for key, role, name in re.findall(
                r'\[(TRAINER_\w+)\]\s*=\s*\{[^}]*?\.trainerClass\s*=\s*TRAINER_CLASS_(\w+),'
                r'[^}]*?\.trainerName\s*=\s*_\("([^"]+)"\)', (data / 'trainers.h').read_text()):
            title = classes[role].replace('{PKMN}', 'Pokémon').title()
            title = title.replace('Pokémaniac', 'PokéManiac').replace(' And ', ' and ')
            self.trainers[key] = (title, name.title())

    def read_scripts(self, path):
        # Stop at each label so an ordinary NPC never inherits the next battle.
        battles = {}
        for script, block in blocks(path):
            strings = re.findall(r'^\s*\.string\s+"(.*)"', block, re.M)
            if strings:
                self.text[script] = ''.join(strings)
            greeting = re.search(r'^\s*(?:msgbox|message)\s+(\w+)', block, re.M)
            if greeting:
                self.greetings[script] = greeting[1]
            battle = re.search(r'^\s*trainerbattle_(\w+)\s+(TRAINER_\w+),\s*(\w+)', block, re.M)
            if battle:
                battles[script] = battle[2]
                if battle[1] in ('single', 'double'):
                    self.intros[script] = battle[3]
        return battles

    @lru_cache(None)
    def battles(self, area):
        return self.read_scripts(self.root / 'data/maps' / area / 'scripts.inc')

    def intro(self, area, event):
        self.battles(area)
        script = event['script']
        ref = CHALLENGES.get(script) or CHALLENGES.get(event.get('local_id')) or self.intros.get(script)
        if ref:
            return dialogue(self.text[ref])
        if event['trainer_type'] != 'TRAINER_TYPE_NONE':
            raise ValueError(f'No challenge text for {script}')

    def conversation(self, area, event, optional=False):
        self.battles(area)
        script = event['script']
        keys = SCENES.get(event.get('local_id')) or CONVERSATIONS.get(script)
        if not keys:
            if script == '0x0':
                return None
            if optional and script not in self.greetings:return None
            if script not in self.greetings:
                raise ValueError(f'No conversation for {area} {script}')
            keys = (self.greetings[script],)
        screens = []
        for key in keys:
            if optional and key not in self.text:return None
            text = self.text[key]
            if key in SAVE_WORDS:
                text = text.replace('{STR_VAR_1}', SAVE_WORDS[key])
            # Skip interactive menus or save-dependent responses.
            if optional and re.search(r'{(?!(?:PLAYER|KUN|RIVAL|POKEBLOCK)})',text):return None
            screens.extend(dialogue(text))
        return screens

    def label(self, area, event):
        script = event['script']
        gfx = event['graphics_id'].removeprefix('OBJ_EVENT_GFX_')
        if event['flag']=='FLAG_HIDE_FALLARBOR_HOUSE_PROF_COZMO':return 'Professor Cozmo'
        if gfx in ('TATE','LIZA','BRAWLY','ROXANNE','NORMAN','WATTSON','JUAN','FLANNERY','WINONA'):
            return 'Leader '+gfx.title()
        # Victor asks before starting the family battle in a separate block.
        if script == 'Route111_EventScript_Victor':
            script = 'Route111_EventScript_BattleWinstrates'
        trainer = self.battles(area).get(script, LEADERS.get(gfx))
        if trainer:
            role, name = self.trainers[trainer]
            if ' & ' in name:
                # The battle card is shared. Each partner has a separate event.
                member = script.rsplit('_', 1)[-1]
                if member not in name.split(' & '):
                    raise ValueError((script, trainer, name))
                return 'Twin ' + member if role == 'Twins' else f'{member} ({role})'
            return f'{role} {name}'
        if event['trainer_type'] != 'TRAINER_TYPE_NONE':
            raise ValueError(f'No battle found for {script}')
        if script in EVENT_ROLES:
            return EVENT_ROLES[script]
        # Shared scripts in data/scripts/gabby_and_ty.inc span several routes.
        if script.startswith('GabbyAndTy_EventScript_GabbyBattle'):
            return 'Reporter Gabby'
        if script.startswith('GabbyAndTy_EventScript_TyBattle'):
            return 'Cameraman Ty'
        local = event.get('local_id', '')
        if local.endswith('_BRINEY'):
            return 'Mr. Briney'
        if local.endswith('_DEVON_EMPLOYEE'):
            return 'Devon Employee'
        if local == 'LOCALID_PETALBURG_WALLYS_DAD':
            return "Wally's Dad"
        if local == 'LOCALID_RUSTBORO_SCIENTIST':
            return 'Devon Scientist'
        if gfx.startswith('VAR_') and 'RIVAL' in event['flag']:
            return 'May'  # Matches the rival sprite selected by objects.py.
        if gfx in ROLES:
            return ROLES[gfx]
        role = re.sub(r'_(?:\d+|M|F)$', '', gfx)
        return ROLES.get(role, role.replace('_', ' ').title())
