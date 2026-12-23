"""Resolve Emerald object graphics without running the object exporter."""
import re


class FieldGraphics:
    def __init__(self, root):
        def header(name):
            return (root/'src/data/object_events'/('object_event_'+name+'.h')).read_text()

        self.ids=dict(re.findall(r'\[OBJ_EVENT_GFX_(\w+)\]\s*=\s*&gObjectEventGraphicsInfo_(\w+)',header('graphics_info_pointers')))
        self.info=dict(re.findall(r'const struct ObjectEventGraphicsInfo gObjectEventGraphicsInfo_(\w+) = \{(.*?)\};',header('graphics_info'),re.S))
        self.pics=dict(re.findall(r'(sPicTable_\w+)\[\] = \{\s*\w+\(gObjectEventPic_(\w+)',header('pic_tables')))
        self.files=dict(re.findall(r'gObjectEventPic_(\w+)\[\] = INCGFX_U32\("graphics/object_events/pics/([^"]+)',header('graphics')))

    def resolve(self, name):
        body=self.info[name]
        def field(key):
            return re.search(r'\.'+key+r'\s*=\s*(\w+)',body)[1]
        images=field('images')
        path=self.files[self.pics[images]]
        return path,int(field('width')),int(field('height')),field('anims')+':'+images
