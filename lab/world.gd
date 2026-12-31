extends "res://arena.gd"
var save_file = "user://wild-v5.cfg"
const NAMES = ["Starter","Twin skull","Forked tail","Carapace"]
const FRAME_TEXT = ["","Every third clean hit strikes twice","Tail skills deal 75% more damage","Light load. Keep room for organs"]
const SITE = ["Spring","Ruins","Cache","Oracle","Blood well","Sky rift","Gate","Gene pool"]
const EXTENT=Vector2(2440,1310)
var trail=[]
var route=[]
var scent=0.0
var following=-1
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
		for key in ["trail","route","sites","pos","evo","kills","nests","cleared","seen","field_seed","practice"]:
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
		if key in ["trail","route","sites","pos","evo","kills","nests","cleared","seen","field_seed","practice"]:
			set(key,cfg.get_value("map",key))
	for key in cfg.get_section_keys("body"):
		if key in ["stage","hp","gear","ranks","frame","extra","gene","mutation","essence","elapsed","hits","dealt"]:
			d.set(key,cfg.get_value("body",key))
	if not sites.is_empty() and not sites[0].has("home"):
		pos*=Vector2(2.1,2.45)
		for s in sites:
			s.p*=Vector2(2.1,2.45)
			s.home=s.p
			s.angle=0.0
			s.speed=0.5
	discover()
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
	var rng=RandomNumberGenerator.new()
	rng.seed=field_seed
	pos=EXTENT*0.5+Vector2(rng.randf_range(-255,255),rng.randf_range(-124,124))
	destination=Vector2.ZERO
	following=-1
	route=[]
	trail=[]
	scent=0
	sites=[]
	var bag=[0,1,2,0,1,2,0,1,2,0,1,2,3,4,5,6,7,8,10]
	bag.shuffle()
	var first=rng.randi_range(0,2)
	var order=[first,(first+1)%3,(first+2)%3,9]+bag
	var angle=rng.randf_range(-0.45,0.45)
	var count=0
	for i in order.size():
		var code=order[i]
		var p=Vector2.ZERO
		if i<3:
			p=pos+Vector2.RIGHT.rotated(angle+i*TAU/3)*rng.randf_range(180,246)
		else:
			var best_score=-1.0
			for trial in 80:
				var candidate=Vector2(rng.randf_range(110,2330),rng.randf_range(95,1215))
				var spacing=candidate.distance_to(pos)
				if code!=9:
					for other in sites:
						spacing=minf(spacing,candidate.distance_to(other.home))
				if spacing>best_score:
					best_score=spacing
					p=candidate
				if spacing>(980 if code==9 else 275):
					break
		var elite=0
		var nest=false
		if code<3:
			count+=1
			nest=d.stage%2==0 and count in [5,11]
			if nest or count in [4,9,13]:
				elite=rng.randi_range(1,2)
		sites.append({"p":p,"home":p,"angle":rng.randf()*TAU,"speed":rng.randf_range(0.34,0.85),"code":code,"elite":elite,"nest":nest,"done":false})
	if not practice:
		best=maxi(best,d.stage)
	show_panel("map")
	discover()
	checkpoint()

func offset_map():
	return Vector2(0,86)-(pos-Vector2(576,203)).clamp(Vector2.ZERO,EXTENT-Vector2(1152,407))

func roam(dt):
	for s in sites:
		if s.code>=3 or s.done or s.nest or s.p.distance_to(pos)<90:
			continue
		s.angle+=dt*s.speed
		var wander=Vector2(cos(s.angle),sin(s.angle*1.7))*[48,71,55][s.code]
		s.p=s.p.move_toward(s.home+wander,dt*[32,58,41][s.code])

# A shed scale leaves a winding detour after the first successful hunt.
func start_trail():
	var rng=RandomNumberGenerator.new()
	rng.seed=field_seed+7919
	var q=pos
	for j in 3:
		var goal=EXTENT*0.5-q
		var turn=goal.angle() if j==0 else (q-pos).angle()
		var point=q
		for attempt in 48:
			var direction=turn+rng.randf_range(-1.36,1.36)
			var candidate=q+Vector2.RIGHT.rotated(direction)*rng.randf_range(242,388)
			if not Rect2(96,98,2248,1114).has_point(candidate):
				turn+=0.3
				continue
			var gap=500.0
			for site in sites:
				gap=minf(gap,candidate.distance_to(site.p))
			for prior in trail:
				gap=minf(gap,candidate.distance_to(prior))
			if gap>103:
				point=candidate
				break
		if point==q:
			point=q+q.direction_to(EXTENT*0.5+Vector2(100,100))*210
		trail.append(point)
		q=point

func discover():
	if route.is_empty() or route.back().distance_to(pos)>70:
		route.append(pos)
		if route.size()>200:
			route.pop_front()
	near=-1
	var dist=85.0
	for i in sites.size():
		var s=sites[i]
		var delta=pos.distance_to(s.p)
		if delta<(110 if s.code==8 else 306) or (evo>=100 and (s.code==9 or s.nest)):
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
	following=-1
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
	if action in ["marrow","nectar"] and screen=="cache":
		trail.clear()
		if action=="marrow":
			d.extra+=1
			back("New rib    /    +1 permanent load this run")
		else:
			d.hp=120
			d.essence+=2
			back("Royal nectar    /    Full HP and +2 essence")
	elif action=="reset" and screen=="lab":
		show_panel("confirm")
	elif action=="cancel":
		show_panel("lab")
	elif action=="reset":
		reset_run()
	elif action=="return":
		show_panel("map")
		checkpoint()
	elif action=="scan" and screen=="map":
		if scent<=0:
			scent=5.0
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
		if kills==1:
			start_trail()
		consume(grown+"    +%d EVO"%points,points)
		if kills==1:
			announce(grown+"   /   Violet tracks nearby!")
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
	if screen in ["result","confirm","cache"]:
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
			destination=point-offset_map()
			following=-1
			for i in seen:
				if not sites[i].done and destination.distance_to(sites[i].p)<45:
					following=i
					break
		return
	if e is InputEventScreenDrag:
		super._input(e)
	elif e is InputEventKey and e.pressed and not e.echo:
		if e.keycode==KEY_Q:
			choose("scan")
		elif e.keycode==KEY_B:
			choose("inspect")
		elif e.keycode in [KEY_J,KEY_E,KEY_ENTER,KEY_SPACE]:
			choose("use")
		elif e.keycode in [KEY_TAB,KEY_ESCAPE]:
			lab()
	elif e is InputEventJoypadButton and e.pressed:
		if e.button_index==JOY_BUTTON_Y:
			choose("scan")
		elif e.button_index==JOY_BUTTON_X:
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
	scent=maxf(0,scent-dt)
	roam(dt)
	if following>=0:
		destination=sites[following].p
	var v=movement()
	if v.length()>0.1:
		destination=Vector2.ZERO
		following=-1
		pos+=v.limit_length()*dt*229
	elif destination!=Vector2.ZERO:
		if following>=0 and pos.distance_to(destination)<65:
			following=-1
			destination=Vector2.ZERO
		else:
			pos=pos.move_toward(destination,dt*265)
	pos=pos.clamp(Vector2(48,48),EXTENT-Vector2(48,48))
	if not trail.is_empty() and pos.distance_to(trail[0])<44:
		if trail.size()==1:
			destination=Vector2.ZERO
			following=-1
			show_panel("cache")
			return
		trail.pop_front()
		announce("Violet tracks   /   %d of 3"%(3-trail.size()))
		checkpoint()
	discover()
	queue_redraw()

func _draw():
	art_time=clock
	silhouette=d.frame
	swamp_art=d.stage%2==0
	if screen=="map":
		buttons.clear()
		draw_map()
	else:
		super._draw()
		if screen=="cache":
			relic(Vector2(576,114),3,150)
			label(576,241,"THE HIDDEN MOLT",37,Color("e6adff"))
			label(576,294,"The old shell holds one last gift.",21)
			button(Rect2(158,360,394,108),"marrow","Extra rib   /   +1 capacity")
			button(Rect2(600,360,394,108),"nectar","Full HP   /   +2 essence")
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

func map_key():
	var box=Rect2(217,510,216,117)
	tile(box,INK,Color("456268"))
	for walk in route:
		draw_circle(box.position+walk/EXTENT*box.size,12,Color("204144"))
	for i in seen:
		var s=sites[i]
		if not s.done:
			var c=RED if s.nest else (GOLD if s.code>=3 else DIM)
			draw_circle(box.position+s.p/EXTENT*box.size,5 if s.code==9 else 3,c)
	draw_circle(box.position+pos/EXTENT*box.size,5,MINT)

func draw_map():
	var off=offset_map()
	var player=pos+off
	habitat(Rect2(off,EXTENT))
	for j in 97:
		var q=Vector2(posmod(738*j+field_seed,2350)+40,posmod(j*j*49+field_seed,1200)+60)+off
		if not Rect2(0,86,1152,407).has_point(q):
			continue
		var ink=Color("9564c6" if swamp_art else "85ad50")
		for k in 4:
			draw_line(q+Vector2(3*k,0),q+Vector2(k*6-5,-5-(j+k*7)%13),ink.darkened(k*0.15),3)
	for j in 19:
		draw_arc(player,215+j*21,0,TAU,96,Color(0.01,0.05,0.09,minf(0.69,j*0.052)),22)
	var ping=scent>2.2
	if ping:
		draw_arc(player,(5-scent)*268,0,TAU,96,Color("72fcdc80"),3)
	if destination!=Vector2.ZERO:
		draw_circle(destination+off,13,MINT,false,2)
	for i in sites.size():
		var s=sites[i]
		var p=s.p+off
		var dist=pos.distance_to(s.p)
		var dir=pos.direction_to(s.p)
		var visible=Rect2(25,116,1102,344).has_point(p)
		var goal=evo>=100 and (s.nest or (s.code==9 and (cleared or d.stage%2==1 or nests==2)))
		if not s.done and ((goal and not visible) or (ping and dist>280 and dist<790 and s.code!=8)):
			var tip=player+dir*128
			var color=GOLD if s.code>=3 else (RED if s.elite else MINT)
			draw_colored_polygon(PackedVector2Array([tip+dir*9,tip-dir*6+dir.orthogonal()*6,tip-dir*6-dir.orthogonal()*6]),color)
		if not seen.has(i):
			if not s.done and dist<490:
				var clue=GOLD if s.code>=3 else Color("aae7bd")
				for j in 4:
					var q=player+dir*(124+19*j)+dir.orthogonal()*sin(j*3.6)*8
					draw_circle(q,2.0+j*0.6,clue)
			continue
		if not visible:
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
				draw_rect(Rect2(p.x-27,p.y+28,54,18),INK)
				label(p.x,p.y+43,"NEST" if s.nest else "ELITE",14,col)
		else:
			relic(p,s.code-2,66 if s.code==9 else 55)
			var width=13+title_for(s).length()*9
			draw_rect(Rect2(p.x-width/2.0,p.y+24,width,20),Color("07161de8"))
			label(p.x,p.y+40,title_for(s),15,col)
	if not trail.is_empty():
		var dir=pos.direction_to(trail[0])
		var dist=pos.distance_to(trail[0])
		var tint=Color("e9a0ff")
		if dist<410:
			var q=trail[0]+off
			draw_circle(q,23+4*sin(clock*4),Color("bd4dff55"))
			draw_circle(q,17,tint,false,2)
			if trail.size()==1:
				relic(q,3,45)
			else:
				draw_set_transform(q,PI/4)
				draw_rect(Rect2(-6,-6,12,12),tint)
				draw_set_transform(Vector2.ZERO,0)
		if scent>2.2 or dist<520:
			for j in 6:
				var q=player+dir*(45+j*14)+dir.orthogonal()*(4 if j%2 else -4)
				draw_circle(q,4+sin(clock*6-j),tint)
	draw_circle(player,29+sin(clock*4)*3,MINT,false,2)
	creature(player,0,3,clock,d.gear,false,d.ranks)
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
	map_key()
	if near>=0:
		var s=sites[near]
		label(648,542,title_for(s),24,GOLD)
		var hint="Inspect this location"
		if s.code==9:
			hint=objective()
		elif s.code==8:
			hint="Cross with Wings Lv.2"
		elif s.code<3:
			var drop=d.rules.prey[s.code].loot if d.stage%2 else d.rules.marsh[s.code][2]
			hint="%s   /   %s    +%d EVO"%[d.rules.parts[int(drop[0])][0],d.rules.parts[int(drop[1])][0],18 if s.elite else 10]
		label(648,582,hint,17,DIM)
		button(Rect2(867,522,241,86),"use","HUNT   /   J" if s.code<3 else "ENTER   /   J")
	else:
		button(Rect2(867,522,241,86),"scan","TRACK   /   Q" if scent<=0 else "TRACK   %.1f"%scent)
		label(650,544,"Follow tracks  •  Tap or WASD",19)
		label(650,584,"Violet trail   /   %d of 3"%(3-trail.size()) if not trail.is_empty() and not ping else ("Gold: relic    Red: elite    Mint: prey" if ping else "Get close, then press J or A"),17,DIM)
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
		relic(Vector2(576,80),6,125)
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
		relic(Vector2(576,78),code-2,104)
		label(576,171,title_for(sites[active]).to_upper(),40,MINT)
		label(576,252,{3:"Recover up to 60 HP",4:"Ancient DNA   +15 EVO",5:"Gain 1 essence for stronger attacks",6:"Reveal every location",7:"Pay 24 HP for 2 essence",10:"Dormant DNA   +1 essence"}[code],24)
		if code!=7 or d.hp>24:
			button(Rect2(311,373,248,69),"event","ACCEPT")
		button(Rect2(593,373,248,69),"return","LEAVE")
