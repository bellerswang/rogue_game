extends "res://arena.gd"
var save_file = "user://wild-v5.cfg"
const NAMES = ["Starter","Twin skull","Forked tail","Carapace"]
const FRAME_TEXT = ["","Every third clean hit strikes twice","Tail skills deal 75% more damage","Light load. Keep room for organs"]
const SITE = ["Spring","Ruins","Cache","Oracle","Blood well","Sky rift","Gate","Gene pool"]
var sites = []
var pos = Vector2(133,290)
var destination = Vector2.ZERO
var active = -1
var near = -1
var evo = 0
var kills = 0
var nests = 0
var cleared = false
var seen = []
var message = ""
var notice = 0.0
var best = 1
var practice = false
var field_seed = 0
var selected_gene = 0
var save_enabled = true


func _ready():
	super._ready()
	if not save_enabled or not restore():
		reset_run()

func checkpoint():
	if not save_enabled:
		return
	var cfg = ConfigFile.new()
	cfg.set_value("record","stage",best)
	if screen!="result":
		for key in ["sites","pos","evo","kills","nests","cleared","seen","field_seed","practice"]:
			cfg.set_value("map",key,get(key))
		for key in ["stage","hp","gear","ranks","frame","extra","gene","mutation","essence","elapsed","hits","dealt"]:
			cfg.set_value("body",key,d.get(key))
	cfg.save(save_file)

func restore():
	var cfg = ConfigFile.new()
	if cfg.load(save_file)!=OK:
		return false
	best = cfg.get_value("record","stage",1)
	if not cfg.has_section("map"):
		return false
	for key in cfg.get_section_keys("map"):
		if key in ["sites","pos","evo","kills","nests","cleared","seen","field_seed","practice"]:
			set(key,cfg.get_value("map",key))
	for key in cfg.get_section_keys("body"):
		if key in ["stage","hp","gear","ranks","frame","extra","gene","mutation","essence","elapsed","hits","dealt"]:
			d.set(key,cfg.get_value("body",key))
	show_panel("map")
	announce("Hunt resumed")
	return true

func announce(msg):
	message=msg
	notice=2.3

func reset_run():
	var params=d.rules
	d=Duel.new()
	d.rules=params
	practice=false
	rate=1
	generate()

func generate():
	notice=0
	message=""
	glow=0
	evo=0
	kills=0
	nests=0
	cleared=false
	active=-1
	near=-1
	seen=[]
	field_seed=randi()%100000
	pos=Vector2(118,339)
	destination=Vector2.ZERO
	sites=[]
	var bag=[0,1,2,0,1,2,0,1,2,0,1,2,0,1,2,3,4,5,6,7,8,10]
	bag.shuffle()
	# First hunt always within view, with a bat for the secret route.
	bag.erase(1)
	bag.push_front(1)
	var count=0
	for cell in 24:
		if cell==12:
			continue
		var p=Vector2(115+(cell%6)*184,145+floori(cell/6.0)*97)+Vector2(randi_range(-17,17),randi_range(-7,7))
		var code=9 if cell==5 else int(bag.pop_front())
		if cell==0:
			p=Vector2(130,148)
		var elite=0
		var nest=false
		if code<3:
			count+=1
			nest=d.stage%2==0 and count in [5,11]
			if nest or count in [4,9,13]:
				elite=randi_range(1,2)
		sites.append({"p":p,"code":code,"elite":elite,"nest":nest,"done":false})
	if not practice:
		best=maxi(best,d.stage)
	show_panel("map")
	discover()
	checkpoint()

func discover():
	near=-1
	var dist=72.0
	for i in sites.size():
		var s=sites[i]
		var delta=pos.distance_to(s.p)
		if delta<(88 if s.code==8 else 266) or s.code==9 or (s.nest and evo>=100):
			if not seen.has(i):
				seen.append(i)
		if not s.done and delta<dist:
			dist=delta
			near=i

func objective():
	if cleared:
		return "Gate open. Enter when ready"
	if evo<100:
		return "Hunt or explore to reach 100 EVO"
	if d.stage%2==0 and nests<2:
		return "Destroy nests   %d / 2"%nests
	return "Challenge the guardian at the gate"

func enter_site(i):
	if i<0 or sites[i].done:
		return
	active=i
	var s=sites[i]
	var code=s.code
	if code<3:
		duel(code,s.elite)
	elif code==9:
		if cleared:
			show_panel("breakthrough")
		elif evo>=100 and (d.stage%2==1 or nests>=2):
			duel(3,0)
		else:
			announce(objective())
	elif code==8:
		if d.gear[1]==2 and d.ranks[1]>=2:
			show_panel("secret")
		else:
			announce("Sky rift requires Wings Lv.2")
	elif code==10 and d.stage>1:
		selected_gene=0
		show_panel("gene")
	else:
		show_panel("event")

func duel(n,elite):
	checkpoint()
	last_hits=d.hits
	d.recovery=0
	d.start(n,false)
	d.tune(n,elite,kills)
	if active>=0 and sites[active].code==8:
		d.prey.name="SKY WARDEN"
		d.prey.hint="Defeat the warden for a permanent load slot"
	show_panel("play")

func finish_fight(skip=false):
	if skip:
		practice=true
	if d.phase=="dead":
		show_panel("result")
		checkpoint()
		return
	grade="LAB" if skip else ("S" if d.broken and d.hits==last_hits else ("A" if d.broken else "B"))
	d.recovery={"LAB":35,"S":55,"A":45,"B":35}[grade]
	if active>=0 and sites[active].code==9:
		cleared=true
		d.hp=120
		back("Guardian slain! Enter the gate to evolve.")
	elif active>=0 and sites[active].code==8:
		d.extra+=1
		d.essence+=2
		consume("Sky heart   +1 load   +2 essence",15)
	elif active<0:
		back("Practice complete")
	else:
		show_panel("loot")

func back(msg):
	active=-1
	near=-1
	destination=Vector2.ZERO
	show_panel("map")
	discover()
	announce(msg)
	checkpoint()

func consume(msg,points):
	sites[active].done=true
	evo=mini(100,evo+points)
	back(msg)

func advance(body):
	if d.load_of(d.ranks,body)>mini(15,9+4*d.stage)+d.extra:
		return
	d.frame=body
	d.stage+=1
	d.hp=120
	d.essence+=1
	generate()
	show_panel("arrival")

func choose(action):
	if action=="reset" and screen=="lab":
		show_panel("confirm")
	elif action=="cancel":
		show_panel("lab")
	elif action=="reset":
		reset_run()
	elif action=="return":
		show_panel("map")
		checkpoint()
	elif action=="use":
		enter_site(near)
	elif action=="sky":
		duel(1,2)
	elif action=="event":
		var code=sites[active].code
		var msg="Relic   +15 EVO"
		var gain=15
		match code:
			3:
				d.hp=mini(120,d.hp+60)
				msg="Spring   +60 HP"
				gain=0
			5:
				d.essence+=1
				msg="Cache   +1 essence"
				gain=0
			6:
				seen=range(sites.size())
				msg="Map revealed"
				gain=0
			7:
				if d.hp<=24:
					return
				d.hp-=24
				d.essence+=2
				msg="Blood pact   +2 essence"
				gain=0
			10:
				d.essence+=1
				msg="Dormant DNA   +1 essence"
				gain=0
		consume(msg,gain)
	elif action=="gene_slot":
		selected_gene=(selected_gene+1)%3
	elif action.begins_with("mut"):
		if d.ranks[selected_gene]>0:
			d.gene=d.gear[selected_gene]
			d.mutation=int(action.right(1))
			consume("Mutation bound   /   "+d.ability(selected_gene)[0],0)
	elif action.begins_with("body"):
		advance(int(action.right(1)))
	elif action.begins_with("loot") or action=="bank":
		if screen!="loot" or active<0:
			return
		var s=sites[active]
		var points=18 if s.elite else 10
		if action=="bank":
			d.essence+=1
			grown="+1 essence"
		else:
			var id=int(action.right(1))
			if not id in d.offers():
				return
			d.equip(id)
			grown=d.ability(id>>1)[0]+"  Lv.%d"%d.ranks[id>>1]
		glow=1.4
		d.hp=mini(120,d.hp+d.recovery)
		kills+=1
		if s.nest:
			nests+=1
		consume(grown+"    +%d EVO"%points,points)
	elif action in ["reveal","evo","jump","warp"]:
		practice=true
		if action=="reveal":
			seen=range(sites.size())
		elif action=="evo":
			evo=100
		elif action=="jump":
			d.stage+=1
			generate()
			return
		elif action=="warp":
			for s in sites:
				if s.code==9:
					pos=s.p
		back("LAB   /   "+objective())
	elif action=="inspect":
		show_panel("body")
	elif action=="retry" and previous!="play":
		lab()
	elif action=="retry":
		practice=true
		d.hp=120
		duel(d.target,0 if active<0 else sites[active].elite)
	else:
		if action in ["kill","god","time"] or action.begins_with("part") or action.begins_with("grow") or action.begins_with("tune"):
			practice=true
		if action.begins_with("grow") or action.begins_with("part"):
			var index=int(action.right(1))
			if d.ranks[index]<5 and not d.fits(d.gear[index]^(1 if action.begins_with("part") else 0)):
				return
		if action.begins_with("grow"):
			var slot=int(action.right(1))
			if d.ranks[slot]>=5 and d.gene==d.gear[slot]:
				d.gene=-1
		if action=="lab" and screen=="lab" and previous=="map":
			checkpoint()
		super.choose(action)

func lab():
	if screen in ["result","confirm"]:
		return
	super.lab()

func _input(e):
	if screen!="map":
		if screen=="result" and e is InputEventKey and e.keycode in [KEY_ESCAPE,KEY_TAB]:
			return
		super._input(e)
		return
	if e is InputEventScreenTouch or (e is InputEventMouseButton and e.button_index==MOUSE_BUTTON_LEFT):
		var finger=e is InputEventScreenTouch
		var point=e.position-position
		if not e.pressed:
			if finger:
				pointer(e.index,point,false)
			return
		for b in buttons:
			if b[0].has_point(point):
				choose(b[1])
				return
		if finger and point.x<340 and point.y>450:
			contacts[e.index]=3
			stick_base=point
			destination=Vector2.ZERO
		elif point.y>80 and point.y<500:
			destination=point
		return
	if e is InputEventScreenDrag:
		super._input(e)
	elif e is InputEventKey and e.pressed and not e.echo:
		if e.keycode==KEY_B:
			choose("inspect")
		elif e.keycode in [KEY_J,KEY_E,KEY_ENTER,KEY_SPACE]:
			choose("use")
		elif e.keycode in [KEY_TAB,KEY_ESCAPE]:
			lab()
	elif e is InputEventJoypadButton and e.pressed:
		if e.button_index==JOY_BUTTON_X:
			choose("inspect")
		elif e.button_index==JOY_BUTTON_A:
			choose("use")
		elif e.button_index==JOY_BUTTON_START:
			lab()

func _physics_process(dt):
	if screen!="map":
		super._physics_process(dt)
		return
	clock+=dt
	notice-=dt
	var v=movement()
	if v.length()>0.1:
		destination=Vector2.ZERO
		pos+=v.limit_length()*dt*229
	elif destination!=Vector2.ZERO:
		pos=pos.move_toward(destination,dt*265)
	pos=pos.clamp(Vector2(48,117),Vector2(1104,459))
	discover()
	queue_redraw()

func _draw():
	silhouette=d.frame
	swamp_art=d.stage%2==0
	if screen=="map":
		buttons.clear()
		draw_map()
	else:
		super._draw()
		if screen=="confirm":
			label(576,228,"Abandon this expedition?",34)
			button(Rect2(300,330,254,70),"cancel","KEEP PLAYING")
			button(Rect2(598,330,254,70),"reset","NEW HUNT",RED)
		if screen=="body":
			label(576,80,"STAGE %d    /    %s"%( [d.stage,NAMES[d.frame]] ),30,MINT)
			creature(Vector2(576,220),0,9,clock,d.gear,false,d.ranks)
			label(576,340,"Load %d / %d     +%d%% damage from essence"%[d.load_of(d.ranks,d.frame),d.capacity(),roundi(9*sqrt(d.essence))],20,GOLD)
			for i in 3:
				var x=240+336*i
				label(x,413,d.ability(i)[0]+"   Lv."+str(d.ranks[i]),22)
				label(x,448,["Power","Haste"][d.mutation] if d.gene==d.gear[i] else d.ability(i)[1],17,MINT)
			label(576,505,FRAME_TEXT[d.frame],18)
			button(Rect2(436,546,280,65),"return","BACK")
		if screen in ["breakthrough","arrival","event","gene","secret"]:
			draw_choice()

func settings():
	super.settings()
	if previous=="map":
		label(245,567,"LOAD  %d / %d"%[d.load_of(d.ranks,d.frame),d.capacity()],18,MINT)

func result():
	label(576,95,"END OF THE HUNT",39,RED)
	creature(Vector2(576,224),0,10,clock,d.gear,false,d.ranks)
	label(576,355,"Stage %d   /   %s   /   Best %d"%[d.stage,biome(),best],24,GOLD)
	label(576,403,readout(),21)
	button(Rect2(424,485,304,71),"reset","NEW EXPEDITION")

func biome():
	return "MOSSWOOD" if d.stage%2 else "FEN OF SPORES"

func title_for(s):
	if s.code<3:
		var prefix="NEST  " if s.nest else ("ELITE  " if s.elite else "")
		return prefix+(d.rules.prey[s.code].name if d.stage%2 else d.rules.marsh[s.code][0])
	if s.code==8 and (d.gear[1]!=2 or d.ranks[1]<2):
		return "Updraft"
	if s.code==9 and cleared:
		return "ASCEND"
	return SITE[s.code-3]

func terrain():
	var swamp=d.stage%2==0
	draw_rect(Rect2(-500,-500,2200,1800),Color("0b1222" if swamp else "071e23"))
	var land=Color("293253" if swamp else "174440")
	var bush=Color("765896" if swamp else "29715a")
	var leaf=Color("cd9adc" if swamp else "6bb278")
	var river=Color("17203e" if swamp else "123647")
	for i in 36:
		for j in 13:
			var x=i*32
			var y=82+j*32
			var v=posmod(i*151+j*173+i*j*17+field_seed,101)
			var stream=absf(i-17-3*sin(j*0.57+field_seed%8))<1.45
			var c=river if stream else land
			draw_rect(Rect2(x,y,32,32),c.lightened(v*0.00049))
			if stream:
				draw_rect(Rect2(x+6,y+v%23,14,2),Color("437281"))
			elif v<23:
				draw_rect(Rect2(x+7,y+12,5,5),bush)
				draw_rect(Rect2(x+15,y+7,4,9),bush)
			if not stream and (j==0 or j==12 or v>89):
				draw_rect(Rect2(x+2,y+16,30,13),Color("102534"))
				draw_rect(Rect2(x+5,y+6,24,16),bush)
				draw_rect(Rect2(x+10,y,15,12),bush)
				draw_rect(Rect2(x+11,y,9,4),leaf)
				if swamp:
					draw_rect(Rect2(x+20,y+5,5,5),GOLD)

func draw_map():
	terrain()
	for i in sites.size():
		var s=sites[i]
		var p=s.p
		if not seen.has(i):
			draw_circle(p,31,Color("071921ce"))
			draw_circle(p,33,Color("284a59"),false,2)
			label(p.x,p.y+6,"?",21,DIM)
			continue
		if s.done:
			draw_circle(p,5,Color("759394"))
			continue
		var col=MINT
		if s.code==9 or s.elite or s.code==8:
			col=GOLD
		if s.nest:
			col=RED
		draw_circle(p,31,Color("081b25ca"))
		draw_circle(p,32,col if i==near or col!=MINT else Color("487073"),false,3 if i==near else 1)
		if s.code<3:
			creature(p,s.code+1,3,clock+i)
			if s.elite:
				label(p.x,p.y+44,"NEST" if s.nest else "ELITE",14,col)
		else:
			if s.code in [8,9]:
				draw_arc(p+Vector2(0,9),19,PI,TAU,12,col,5)
				for offset in [-19,19]:
					draw_rect(Rect2(p+Vector2(offset-3,8),Vector2(6,12)),col)
				draw_circle(p+Vector2(0,5),6+2*sin(clock*3),col)
			else:
				draw_set_transform(p,PI/4)
				draw_rect(Rect2(-12,-12,24,24),col)
				draw_rect(Rect2(-6,-6,12,12),PANEL)
				draw_set_transform(Vector2.ZERO,0)
			label(p.x,p.y+42,title_for(s),15,col)
	draw_circle(pos,29+sin(clock*4)*3,MINT,false,2)
	creature(pos,0,3,clock,d.gear,false,d.ranks)
	draw_rect(Rect2(0,0,1152,87),INK)
	label(158,33,"%02d   /   %s"%[d.stage,biome()],21,MINT)
	label(158,65,"HP %d   •   LOAD %d/%d"%[d.hp,d.load_of(d.ranks,d.frame),d.capacity()],17)
	label(548,34,objective(),21)
	bar(344,53,328,evo/100.0,GOLD)
	label(736,65,"%d EVO"%evo,18,GOLD)
	button(Rect2(824,15,134,55),"lab","LAB")
	button(Rect2(972,15,144,55),"inspect","BODY")
	draw_rect(Rect2(0,491,1152,157),INK)
	draw_circle(Vector2(128,563),60,PANEL)
	draw_circle(Vector2(128,563)+stick*39,23,MINT)
	if near>=0:
		var s=sites[near]
		label(523,542,title_for(s),24,GOLD)
		var hint="Inspect this location"
		if s.code==9:
			hint=objective()
		elif s.code==8:
			hint="Cross with Wings Lv.2"
		elif s.code<3:
			var drop=d.rules.prey[s.code].loot if d.stage%2 else d.rules.marsh[s.code][2]
			hint="%s   /   %s    +%d EVO"%[d.rules.parts[int(drop[0])][0],d.rules.parts[int(drop[1])][0],18 if s.elite else 10]
		label(523,582,hint,19,DIM)
		button(Rect2(867,522,241,86),"use","HUNT   /   J" if s.code<3 else "ENTER   /   J")
	else:
		label(565,544,"Tap to move   /   WASD or left stick",22)
		label(565,584,"Approach a creature, then press J or A",18,DIM)
	if notice>0:
		tile(Rect2(280,95,592,48),INK,MINT)
		label(576,127,message,19,MINT)
	if practice:
		label(1061,634,"LAB RUN",14,GOLD)

func draw_choice():
	if screen=="breakthrough":
		label(576,78,"BREAK THE FRAME",39,GOLD)
		label(576,128,"Choose one skeleton. Traits stay. Enter stage %d with full HP."%(d.stage+1),20)
		for i in range(1,4):
			var x=576+(i-2)*356
			var used=d.load_of(d.ranks,i)
			var cap=mini(15,9+4*d.stage)+d.extra
			if used<=cap:
				button(Rect2(x-168,176,336,333),"body"+str(i))
			else:
				tile(Rect2(x-168,176,336,333),INK,RED)
			body_preview=i
			creature(Vector2(x,275),0,6,clock,d.gear,false,d.ranks)
			body_preview=-1
			label(x,382,NAMES[i],24,MINT)
			label(x,427,FRAME_TEXT[i],16)
			label(x,475,"LOAD  %d / %d"%[used,cap],18,GOLD if used<=cap else RED)
		button(Rect2(455,549,242,58),"return","STAY HERE")
	elif screen=="arrival":
		label(576,133,"STAGE  %02d"%d.stage,22,MINT)
		label(576,214,biome(),46)
		label(576,288,NAMES[d.frame]+"    /    "+FRAME_TEXT[d.frame],23,GOLD)
		label(576,356,"Find the gene pool. Destroy both nests." if d.stage%2==0 else "Find the gene pool. Hunt stronger elites.",22)
		button(Rect2(424,455,304,73),"return","EXPLORE")
	elif screen=="secret":
		label(576,175,"THE SKY ABOVE",41,GOLD)
		label(576,248,"Your wings caught a hidden updraft.",24)
		label(576,306,"Defeat the Sky Warden for +1 capacity and +2 essence.",21,MINT)
		button(Rect2(311,407,248,69),"sky","TAKE FLIGHT")
		button(Rect2(593,407,248,69),"return","LEAVE")
	elif screen=="gene":
		label(576,90,"GENE POOL",38,MINT)
		label(576,145,"One active mutation. Replacing its organ removes the mutation.",20)
		button(Rect2(387,186,378,62),"gene_slot","Change slot  /  "+d.ability(selected_gene)[0])
		if d.ranks[selected_gene]>0:
			button(Rect2(183,313,380,93),"mut0","Power  +50%   /   recovery -20%")
			button(Rect2(589,313,380,93),"mut1","Haste  +65%   /   power -20%")
		else:
			label(576,370,"Select a grown organ.",21,GOLD)
		button(Rect2(455,493,242,63),"return","LEAVE")
	elif screen=="event":
		var code=sites[active].code
		label(576,171,title_for(sites[active]).to_upper(),40,MINT)
		label(576,252,{3:"Recover up to 60 HP",4:"Ancient DNA   +15 EVO",5:"Gain 1 essence for stronger attacks",6:"Reveal every location",7:"Pay 24 HP for 2 essence",10:"Dormant DNA   +1 essence"}[code],24)
		if code!=7 or d.hp>24:
			button(Rect2(311,373,248,69),"event","ACCEPT")
		button(Rect2(593,373,248,69),"return","LEAVE")
