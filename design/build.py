"""Writes the canvas files: the two app templates, the map, one frame per screen, and canvas.json."""
import json, pathlib, datetime, re

here = pathlib.Path(__file__).parent
out = here / 'project'

PAGE = '''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
<script src="./data.js"></script>
<script src="./app.js"></script>
<link rel="stylesheet" href="./app.css">
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400..700&display=swap">
<style>body{{margin:0}}</style>
</helmet>
{body}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{props}'>
class Component extends DCLogic {{ {logic} }}
</script>
</body>
</html>
'''
APP = 'renderVals() { return CC.vals(this); } componentWillUnmount() { CC.stop(this); }'
SCREENS = ['people', 'person', 'house', 'attendance', 'followup', 'map', 'route', 'meet', 'plan', 'live', 'fields', 'access', 'more']
ROLES = ['pastor', 'admin', 'visitation', 'attendance', 'outreach']

boards = {}
def write(name, title, body, w, h, x, y, page, logic=APP, props=None, **board):
    meta = {**(props or {}), '$preview': {'width': w, 'height': h}}
    (out / f'{name}.dc.html').write_text(PAGE.format(title=title, body=body.strip(), props=json.dumps(meta), logic=logic))
    boards[f'{name}.dc.html'] = {'x': x, 'y': y, 'w': w, 'h': h, 'title': title, 'page': page, **board}

tweaks = {'start': {'editor': 'enum', 'default': 'people', 'options': SCREENS}, 'role': {'editor': 'enum', 'default': 'pastor', 'options': ROLES}}
read = lambda f: (here / 'src' / f).read_text()
ICONS = {'pencil': 'M4 20h4L19 9a2.800 2.800 0 0 0-4-4L4 16zM13.500 6.500l4 4', 'next': 'M9 6l6 6-6 6', 'back': 'M15 6l-6 6 6 6', 'search': 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.300-4.300', 'plus': 'M12 5v14M5 12h14', 'minus': 'M5 12h14', 'check': 'M5 12.500l4.500 4.500L19 7.500', 'close': 'M6 6l12 12M18 6L6 18',
         'lock': 'M7 11V7a5 5 0 0 1 10 0v4M5 11h14v10H5z', 'eye': 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'play': 'M7 4l13 8-13 8z', 'signal': 'M2 8.800a15 15 0 0 1 20 0M5 12.900a10 10 0 0 1 14 0M8.500 16.400a5 5 0 0 1 7 0M12 20h.010'}
def icon(m):
    size = m[2] or 20
    return f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="{ICONS[m[1]]}"></path></svg>'
def src(f):
    html = read(f)
    for part in ['person', 'survey', 'visit', 'tile', 'see']: html = html.replace(f'@{part.upper()}@', read(f'{part}.html'))
    html = re.sub(r'@NAVICON:(\w):(\d+)@', r'<svg width="\2" height="\2" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="{{\1.d}}"></path></svg>', html)
    return re.sub(r'@i:(\w+)(?::(\d+))?@', icon, html)

write('Main', 'Phone app, start here', src('phone.html'), 390, 844, 0, 0, 'phone', props=tweaks, is_interactive=True)
PHONE = [('Attendance', 'Attendance', 'start="attendance"'), ('Outing', 'Live outing', 'start="live" role="outreach"'), ('Offline', 'Live outing, no signal', 'start="live" role="outreach" online="{{ false }}"'),
         ('PersonCard', 'Person card', 'start="person"'), ('PersonVisitation', 'Same card, visitation team', 'start="person" role="visitation"'), ('HouseCard', 'House card', 'start="house"'), ('FollowUp', 'Follow up', 'start="followup"'),
         ('Map', 'Church map', 'start="map"'), ('Route', 'Visit route', 'start="route" role="visitation"'), ('Meet', 'Meeting place', 'start="meet"'), ('Plan', 'Plan an outing', 'start="plan"'),
         ('Fields', 'Card fields', 'start="fields"'), ('Access', 'Roles and access', 'start="access"')]
for i, (name, title, attrs) in enumerate(PHONE, 1):
    write(name, title, f'<dc-import name="Main" {attrs} hint-size="390px,844px"></dc-import>', 390, 844, i % 7 * 470, i // 7 * 1000, 'phone', logic='renderVals() { return {}; }', is_interactive=True)

write('Website', 'Website, start here', src('website.html'), 1360, 1370, 0, 0, 'web', props=tweaks, is_interactive=True, expand='fill')
WEB = [('WebAttendance', 'Attendance', 'start="attendance"', 960), ('WebPlan', 'Plan an outing', 'start="plan"', 1180), ('WebOuting', 'Outing, leader view', 'start="live"', 960),
       ('WebFields', 'Card fields', 'start="fields"', 960), ('WebAccess', 'Roles and access', 'start="access"', 1280), ('WebMap', 'Church map', 'start="map"', 960), ('WebRoute', 'Visit route', 'start="route"', 960)]
for i, (name, title, attrs, h) in enumerate(WEB, 1):
    write(name, title, f'<dc-import name="Website" {attrs} hint-size="100%,{h}px"></dc-import>', 1360, h, i % 2 * 1440, i // 2 * 1450, 'web', logic='renderVals() { return {}; }', is_interactive=True, expand='fill')

write('TownMap', 'Map drawing, shared', src('map.html'), 800, 624, 0, 0, 'parts',
      logic=read('map.js'), props={k: {'editor': None} for k in ['houses', 'pins', 'me', 'areas', 'path', 'view', 'width', 'height', 'label', 'big', 'align']})

index = out / 'canvas.json'
old = json.loads(index.read_text()) if index.exists() else {}
created = old.get('createdOnFiles') or {'v': 1, 'at': datetime.datetime.now(datetime.UTC).strftime('%Y-%m-%dT%H:%M:%SZ')}
index.write_text(json.dumps({'v': 3, 'createdOnFiles': created, 'title': 'Church contact card app', 'launch': {'view': 'canvas', 'page': 'phone'},
    'pages': [{'id': 'phone', 'name': 'Phone app'}, {'id': 'web', 'name': 'Website'}, {'id': 'parts', 'name': 'Parts'}],
    'boards': boards, 'order': list(boards), 'notes': {}, 'designSystems': []}, indent=1))
print(len(boards), 'frames')
