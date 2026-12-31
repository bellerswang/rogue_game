extends "res://art.gd"
const Duel = preload("res://duel.gd")
const MINT = Color("63f5cc")
const GOLD = Color("ffcd76")
const RED = Color("ff746d")
const WHITE = Color("ebfaf5")
const DIM = Color("9abbbf")
const INK = Color("0b1923")
const PANEL = Color("142c38")
const STICK = Vector2(129,546)
const KEYS = [Vector2(1035,546),Vector2(900,546),Vector2(771,546)]
const TUNING = [
	["speed","Move speed",15,120,450],
	["interval","Attack gap",0.02,0.16,0.66],
	["dash","Dash time",0.02,0.09,0.37],
	["immune","Invincible",0.02,0.10,0.60],
	["windup","Enemy tell",0.1,0.5,2.0]]
var d = Duel.new()
var screen = "map"
var previous = "map"
var selection = 0
var buttons = []
var contacts = {}
var stick = Vector2.ZERO
var stick_base = STICK
var pending = [false,false,false]
var held = false
var boxes = false
var rate = 1
var feedback=true
var clock = 0.0
var touch = false
var pad = false
var grade = ""
var grown = ""
var glow = 0.0
var last_hits = 0

func _ready():
	get_viewport().size_changed.connect(layout)
	layout()
	load_tuning()
	print("WILDSPLICE_READY")

func layout():
	position = ((get_viewport_rect().size-Vector2(1152,648))/2).round()
	clear_input()

func load_tuning():
	var cfg = ConfigFile.new()
	if cfg.load("user://lab.cfg")==OK:
		feedback=cfg.get_value("view","feedback",true)
		for t in TUNING:
			d.rules[t[0]] = clampf(cfg.get_value("combat",t[0],d.rules[t[0]]),t[3],t[4])

func save_tuning():
	var cfg = ConfigFile.new()
	for t in TUNING:
		cfg.set_value("combat",t[0],d.rules[t[0]])
	cfg.set_value("view","feedback",feedback)
	cfg.save("user://lab.cfg")

func clear_input():
	contacts.clear()
	stick = Vector2.ZERO
	stick_base = STICK
	pending = [false,false,false]
	held = false

func show_panel(name_id):
	clear_input()
	buttons.clear()
	screen = name_id
	selection = 0
	queue_redraw()

func lab():
	if screen=="lab":
		save_tuning()
		show_panel(previous)
	else:
		previous = screen
		show_panel("lab")

func _notification(what):
	if what==NOTIFICATION_APPLICATION_FOCUS_OUT and is_node_ready():
		clear_input()
		if screen=="play":
			lab()

func finish_fight(_skip=false):
	pass

func choose(action):
	if action=="lab":
		lab()
	elif action=="kill":
		if screen=="play" or (screen=="lab" and previous=="play"):
			d.finish_now()
			finish_fight(true)

	elif action=="shake":
		feedback=not feedback
	elif action=="boxes":
		boxes = not boxes
	elif action=="god":
		d.immortal = not d.immortal
	elif action=="time":
		rate = (rate+1)%3
	elif action=="retry":
		d.start(d.target)
		last_hits = 0
		show_panel("play")
	elif action.begins_with("part"):
		var i = int(action.right(1))
		d.equip(d.gear[i]^1)
	elif action.begins_with("grow"):
		var i = int(action.right(1))
		if d.ranks[i]>=5:
			d.gear[i] = i*2
			d.ranks[i] = 0
			d.primed = 0
		else:
			d.equip(d.gear[i])
	elif action.begins_with("tune"):
		var t = TUNING[int(action[4])]
		var signum = 1 if action.ends_with("+") else -1
		d.rules[t[0]] = clampf(d.rules[t[0]]+signum*t[2],t[3],t[4])

func pointer(id,point,pressed):
	if not pressed:
		if contacts.get(id)==3:
			stick = Vector2.ZERO
			stick_base = STICK
		contacts.erase(id)
		return
	for b in buttons:
		if b[0].has_point(point):
			choose(b[1])
			return
	if screen!="play":
		return
	for i in 3:
		if point.distance_to(KEYS[i])<64:
			contacts[id]=i
			pending[i]=true
			return
	if point.x<525 and not contacts.values().has(3) and id>=0:
		stick_base=point
		contacts[id]=3
	elif id<0:
		contacts[id]=0
		pending[0]=true

func _input(e):
	if e is InputEventScreenTouch:
		touch = true
		pad = false
		pointer(e.index,e.position-position,e.pressed)
	elif e is InputEventScreenDrag:
		if contacts.get(e.index)==3:
			stick = ((e.position-position-stick_base)/62).limit_length()
	elif e is InputEventMouseButton:
		if e.button_index==MOUSE_BUTTON_LEFT:
			pointer(-1,e.position-position,e.pressed)
		elif e.pressed and screen=="play":
			if e.button_index==MOUSE_BUTTON_RIGHT:
				pending[1]=true
			elif e.button_index==MOUSE_BUTTON_MIDDLE:
				pending[2]=true
	elif e is InputEventKey or e is InputEventJoypadButton:
		pad = e is InputEventJoypadButton
		if not pad and e.echo:
			return
		var k = e.keycode if not pad else {
			JOY_BUTTON_A:KEY_J,JOY_BUTTON_B:KEY_SPACE,JOY_BUTTON_X:KEY_K,
			JOY_BUTTON_Y:KEY_F,JOY_BUTTON_START:KEY_TAB,JOY_BUTTON_DPAD_LEFT:KEY_LEFT,
			JOY_BUTTON_DPAD_RIGHT:KEY_RIGHT,JOY_BUTTON_DPAD_DOWN:KEY_DOWN,
			JOY_BUTTON_DPAD_UP:KEY_UP}.get(e.button_index,0)
		if k==KEY_J:
			held = e.pressed and screen=="play"
		if not e.pressed:
			return
		if k==KEY_F:
			choose("kill")
		elif k in [KEY_TAB,KEY_ESCAPE]:
			lab()
		elif screen=="play":
			if k==KEY_J:
				pending[0]=true
			if k==KEY_SPACE:
				pending[1]=true
			if k==KEY_K:
				pending[2]=true
		elif buttons.size()>0:
			if k in [KEY_RIGHT,KEY_D,KEY_DOWN,KEY_S]:
				selection=(selection+1)%buttons.size()
			elif k in [KEY_LEFT,KEY_A,KEY_UP,KEY_W]:
				selection=posmod(selection-1,buttons.size())
			elif k in [KEY_ENTER,KEY_J,KEY_SPACE]:
				choose(buttons[selection][1])

func movement():
	var move = Vector2(float(Input.is_key_pressed(KEY_D))-float(Input.is_key_pressed(KEY_A)),float(Input.is_key_pressed(KEY_S))-float(Input.is_key_pressed(KEY_W)))
	for id in Input.get_connected_joypads():
		var axis = Vector2(Input.get_joy_axis(id,JOY_AXIS_LEFT_X),Input.get_joy_axis(id,JOY_AXIS_LEFT_Y))
		if axis.length()>0.2:
			move=axis
			pad=true
	if stick.length()>0.1:
		move=stick
	return move

func _physics_process(dt):
	clock+=dt
	queue_redraw()
	if screen!="play":
		return
	var move = movement()
	glow = maxf(0,glow-dt)
	var repeat_count = 2 if rate==2 else 1
	for i in repeat_count:
		var prior=d.shake
		d.step(dt*(0.5 if rate==0 else 1.0),move,held or contacts.values().has(0) or pending[0],pending[1],pending[2])
		if feedback and pad and d.shake>prior and d.shake>=3:
			for joy in Input.get_connected_joypads():
				Input.start_joy_vibration(joy,0.23,minf(0.55,d.shake*0.06),0.075)
		pending[0]=false
		pending[1]=false
		if d.freeze<=0 and d.dash_left<=0 and d.guard<=0:
			pending[2]=false
		if d.phase in ["won","dead"]:
			finish_fight()
			break
func label(x,y,msg,size=20,col=WHITE):
	var font = ThemeDB.fallback_font
	var width = font.get_string_size(msg,HORIZONTAL_ALIGNMENT_LEFT,-1,size).x
	draw_string(font,Vector2(round(x-width/2),y),msg,HORIZONTAL_ALIGNMENT_LEFT,-1,size,col)

func tile(rect,col,border):
	draw_rect(rect,col)
	draw_rect(rect,border,false,2)
	draw_rect(Rect2(rect.position,Vector2(11,4)),border)
	draw_rect(Rect2(rect.end-Vector2(11,4),Vector2(11,4)),border)

func button(rect,action,msg="",accent=MINT):
	var lit = (buttons.size()==selection and screen not in ["play","map"]) or rect.has_point(get_local_mouse_position())
	buttons.append([rect,action])
	tile(rect,Color("224443") if lit else PANEL,accent if lit else Color("41626c"))
	if msg!="":
		var c = rect.get_center()
		label(c.x,c.y+7,msg,19,accent if lit else WHITE)

func bar(x,y,w,f,c,h=10):
	draw_rect(Rect2(x,y,w,h),Color("324751"))
	draw_rect(Rect2(x,y,w*clampf(f,0,1),h),c)

func _draw():
	buttons.clear()
	if screen=="play" and feedback:
		draw_set_transform(Vector2(sin(clock*153),cos(clock*127))*d.shake,0)
	grove()
	if screen=="play":
		battle()
	else:
		draw_rect(Rect2(-600,-500,2400,1700),Color("041019ce"))
		match screen:
			"lab": settings()
			"loot": reward()
			"result": result()

func link_text(parts,levels):
	return ["","Hook auto-bites","Dash auto-shoots","Parry triggers Pulse"][d.combo(parts,levels)]

func reward():
	var ids = d.offers()
	if ids.is_empty():
		label(576,315,"No room to grow. Bank essence for permanent run damage.",23,GOLD)
	creature(Vector2(139,85),0,5,clock,d.gear,false,d.ranks)
	label(139,155,"NOW",16,DIM)
	label(576,57,"GROW ONE TRAIT",35)
	label(576,98,"%s    /    %s    /    +%d HP"%[d.prey.name,grade,mini(120-d.hp,d.recovery)],19,GOLD)
	label(576,140,"Load %d / %d    •    Each level costs 1. Swap resets the slot."%[d.load_of(d.ranks,d.frame),d.capacity()],18,DIM)
	for i in ids.size():
		var id = ids[i]
		var slot = id>>1
		var x = 576+(i-(ids.size()-1)*0.5)*356
		var state = d.preview(id)
		var rank = state[1][slot]
		var old = d.ranks[slot]
		var swap = d.gear[slot]!=id
		var name_before = d.ability(slot)[0]
		var action = "GROW" if old==0 else ("REPLACE" if swap else "UPGRADE")
		var accent = RED if swap and old>0 else MINT
		button(Rect2(x-165,178,330,387),"loot"+str(id),"",accent)
		label(x,213,["HEAD","BACK","TAIL"][slot]+"    /    "+action,17,accent)
		creature(Vector2(x,306),0,6,clock,state[0],false,state[1])
		label(x,397,d.rules.parts[id][0]+"   Lv.%d"%rank,26)
		var value = str(d.power(id,rank))
		if not swap:
			value = "%d → "%d.power(id,old)+value
		label(x,437,["Bite ","Shot ","Dash hit +","Counter ","Blast ","Pull "][id]+value+" damage",19,GOLD)
		label(x,477,["Bite exposed prey to heal 4","Hit flying or armoured prey","Dash, then hit within 2s","Block instead of dodging","Reveal hidden prey","Drag prey into bite range"][id],18)
		var cost = "Lose "+name_before+"  Lv.%d"%old if swap and old>0 else ("Replaces "+name_before if swap else "Keeps your other traits")
		if swap and d.gene==d.gear[slot]:
			cost = "Lose "+name_before+" and mutation"
		label(x,507,cost,16,RED if swap and old>0 else DIM)
		var link = link_text(state[0],state[1])
		if link!="":
			label(x,544,"+  "+link,19,MINT)
		elif d.combo(d.gear,d.ranks)!=0:
			label(x,544,"Breaks combo",17,RED)
	button(Rect2(355,577,442,55),"bank","Keep body   /   +1 essence")

func readout():
	return "%.1f s      /      %d damage      /      %d hits taken"%[d.elapsed,d.dealt,d.hits]

func result():
	pass

func settings():
	label(576,52,"COMBAT LAB     /     PAUSED",26,MINT)
	button(Rect2(852,15,215,55),"lab","SAVE & BACK")
	button(Rect2(85,15,215,55),"reset","NEW HUNT")
	for i in 3:
		var x = 243+333*i
		button(Rect2(x-155,91,239,93),"part"+str(i))
		button(Rect2(x+87,91,68,93),"grow"+str(i),"+" if d.ranks[i]<5 else "Base")
		x -= 35
		label(x,128,["HEAD","BACK","TAIL"][i]+"   /   "+d.ability(i)[0]+"  %d/5"%d.ranks[i],17,GOLD)
		label(x,163,d.ability(i)[1],15)
	for i in 5:
		var t = TUNING[i]
		var y = 207+i*59
		label(199,y+32,t[1],20)
		button(Rect2(328,y,62,48),"tune%d-"%i,"-")
		label(456,y+32,"%.2f"%d.rules[t[0]],21,MINT)
		button(Rect2(521,y,62,48),"tune%d+"%i,"+")
	button(Rect2(627,207,207,60),"boxes","Hitboxes   "+("ON" if boxes else "OFF"))
	button(Rect2(856,207,207,60),"god","God mode   "+("ON" if d.immortal else "OFF"))
	button(Rect2(627,284,207,60),"time","Speed   "+["0.5x","1x","2x"][rate])
	button(Rect2(856,284,207,60),"warp","Gate warp")
	label(842,396,"EXPEDITION TOOLS",17,GOLD)
	for i in 4:
		button(Rect2(627+(i%2)*229,411+floori(i/2.0)*58,207,49),["reveal","evo","jump","retry"][i],["Reveal map","100 EVO","Next stage","Reset duel" if previous=="play" else "Back"][i])
	if previous=="play":
		button(Rect2(85,533,319,68),"kill","INSTANT KILL    /    F",RED)
	button(Rect2(442,537,212,55),"shake","Shake   "+("ON" if feedback else "OFF"))
	label(857,569,readout(),17)
	label(737,619,"Tap a slot to swap. Use + to grow. Kill with F / Y.",18,DIM)

func draw_tracer(points,col,weight):
	for j in range(1,points.size()):
		var k=float(j)/points.size()
		draw_line(points[j-1],points[j],Color(col,0.55*k),weight*k+2)
		draw_line(points[j-1],points[j],Color.WHITE,weight*0.32*k)
	draw_circle(points.back(),weight,Color(col,0.32))
	draw_circle(points.back(),weight*0.58,col)
	draw_circle(points.back(),weight*0.26,WHITE)

func warning_ring(p,r,ratio):
	draw_circle(p,r,Color("e6483b46"))
	draw_circle(p,r,RED,false,2)
	draw_arc(p,r-5,-PI/2,-PI/2+TAU*clampf(ratio,0.01,1),50,GOLD,4)

func battle():
	var h = d.hero
	for e in d.effects:
		if e[4]=="bite" and e[3]>0.32:
			h+=e[0].direction_to(e[5])*sin((0.48-e[3])*PI/0.16)*12
	var f = d.foe+d.recoil
	var r = Duel.WIDTH[d.kind]
	if d.phase in ["tell","strike"]:
		var u=clampf(1-d.timer/d.duration,0,1)
		var firing=d.phase=="strike"
		match d.kind:
			0:
				draw_line(d.origin,d.end,Color("ff59433b"),r*2)
				var side = d.facing.orthogonal()*r
				for s in [-1,1]:
					draw_line(d.origin+side*s,d.end+side*s,RED,2)
				for i in range(1,7):
					var q=d.origin.lerp(d.end,i/7.0)
					var c=GOLD if firing or i/7.0<u else RED
					for s in [-1,1]:
						draw_line(q+side*s*0.26-d.facing*9,q,c,4)
			1:
				warning_ring(d.end,84,1.0 if firing else u)
				if firing:
					draw_circle(d.foe,21,Color("07101bae"))
					f.y-=sin(u*PI)*83
			2:
				for i in d.marks.size():
					var dest=d.marks[i]
					var age=d.duration-d.timer
					var land=0.30+0.11*i
					if not firing or age<land:
						warning_ring(dest,61,1.0 if firing else u)
					if firing and age<land:
						var pts=[]
						for j in 9:
							var progress=maxf(0,(age-0.012*(8-j))/land)
							pts.append(f.lerp(dest,progress)-Vector2(0,78*sin(progress*PI)))
						draw_tracer(pts,Color("e2a0ff"),12)
	if boxes:
		draw_circle(h,d.ability(0)[2],Color("55ffbb77"),false,2)
		draw_circle(h,20,MINT,false,2)
		draw_circle(f,25,RED,false,2)
	if d.guard>0 or d.safe>0:
		draw_circle(h,49,GOLD if d.guard>0 else MINT,false,4)
	if glow>0:
		draw_circle(h,53+20*(1.4-glow),Color(MINT,glow/1.4),false,3)
		label(clampf(h.x,120,1030),h.y+69,grown,19,MINT)
	if d.primed>0:
		draw_circle(h,50,Color("9ceaff"),false,3)
		label(h.x,h.y-48,"DIVE",16,MINT)
	creature(h,0,4,clock,d.gear,false,d.ranks)
	if d.concealed():
		draw_circle(f,22,Color("04182290"))
		for i in [-1,1]:
			draw_circle(f+Vector2(i*9,0),4,GOLD)
	else:
		creature(f-Vector2(0,12 if d.flying() else 0),d.kind+1,5 if d.target==3 else 4,clock,[],d.target==3)
	if d.flash>0:
		draw_circle(f,34,Color(1,0.85,0.58,d.flash*2.8))
	for shot in d.shots:
		draw_tracer(shot.trail,GOLD if shot.hook else MINT,11)
		if shot.hook:
			draw_arc(shot.p,12,0,PI*1.6,12,GOLD,4)
	var cue = {"tell":["CHARGE","DIVE","VOLLEY"][d.kind],"open":"EXPOSED","down":"ABSORB","strike":"!"}.get(d.phase,"")
	if cue!="":
		label(clampf(f.x,85,1067),maxf(115,f.y-54),cue,19,RED if d.phase=="tell" else GOLD)
	for e in d.effects:
		var k = 0.48-e[3]
		if k<0.16:
			match e[4]:
				"impact":
					for j in 11:
						var ray=Vector2.RIGHT.rotated(j*2.4)
						var gap=10+k*(186+(j%3)*83)
						draw_line(e[0]+ray*gap,e[0]+ray*(gap+16*(1-k/0.16)),e[2],3)
				"return": draw_circle(e[0].lerp(e[5],k/0.16),9,GOLD)
				"slam","splash","pulse":
					var radius={"slam":84,"splash":61,"pulse":180}[e[4]]
					for delay in [0.0,0.04]:
						if k>delay:
							draw_circle(e[0],radius*(k-delay)/0.16,Color(e[2],1-k*4),false,6)
				"bite":
					var a = e[0].angle_to_point(e[5])
					for j in 5:
						var cut=a+(1.18-k*14 if d.strikes%2==0 else -1.18+k*14)
						draw_arc(e[0],45+255*k+j*3,cut-1.1+j*0.1,cut+0.3,16,Color(MINT,0.35+j*0.14),4)
		if e[1]!="":
			label(e[0].x,e[0].y-36-87*k,e[1],22,e[2])
	draw_set_transform(Vector2.ZERO,0)
	draw_rect(Rect2(0,0,1152,87),INK)
	label(203,35,"VITALS     %d / 120"%d.hp,19,MINT)
	bar(65,51,276,d.hp/120.0,MINT)
	label(634,34,d.prey.name+"    "+str(d.life),21)
	bar(423,46,424,float(d.life)/d.prey.hp,RED)
	bar(423,63,424,float(d.stagger)/d.threshold,GOLD,6)
	button(Rect2(927,15,152,56),"lab","II   LAB")
	draw_circle(stick_base,72,Color("091923a0"))
	draw_circle(stick_base,72,Color("89bebe95"),false,3)
	draw_circle(stick_base+stick*49,26,Color("9fead6b0"))
	for i in 3:
		var p = KEYS[i]
		var c = [MINT,Color("96d7ff"),GOLD][i]
		var radius = 63 if i==0 else 53
		draw_circle(p,radius,INK)
		draw_circle(p,radius,c if d.cd[i]<=0 else DIM,false,4)
		var key = ["A","B","X"][i] if pad else ["J","SPACE","K"][i]
		label(p.x,p.y-5,d.ability(i)[0],20,c)
		for j in d.ranks[i]:
			draw_rect(Rect2(p.x-5+(j-(d.ranks[i]-1)*0.5)*14,p.y-31,10,5),c)
		label(p.x,p.y+21,("%.1f"%d.cd[i]) if d.cd[i]>0 else (["HOLD","TAP","TAP"][i] if touch else key),16)
	draw_rect(Rect2(222,504,470,90),INK)
	label(457,539,d.prey.hint,19,GOLD)
	var link = link_text(d.gear,d.ranks)
	label(457,573,readout() if link=="" else link,18,MINT if link!="" else DIM)



