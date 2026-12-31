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
var screen = "pick"
var previous = "pick"
var options = [0,1,2]
var selection = 0
var buttons = []
var contacts = {}
var stick = Vector2.ZERO
var stick_base = STICK
var pending = [false,false,false]
var held = false
var boxes = false
var rate = 1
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
		for t in TUNING:
			d.rules[t[0]] = clampf(cfg.get_value("combat",t[0],d.rules[t[0]]),t[3],t[4])

func save_tuning():
	var cfg = ConfigFile.new()
	for t in TUNING:
		cfg.set_value("combat",t[0],d.rules[t[0]])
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

func begin(index):
	glow = 0.0
	d.start(index)
	last_hits = 0
	options = [0,1,2]
	options.erase(index)
	show_panel("play")

func reset_run():
	d.gear = [0,2,4]
	d.ranks = [0,0,0]
	glow = 0.0
	d.start(0)
	options = [0,1,2]
	show_panel("pick")

func finish_fight(skip=false):
	grade = "LAB" if skip else ("S" if d.hits==last_hits and d.broken else ("A" if d.broken else "B"))
	d.recovery = {"LAB":35,"S":55,"A":45,"B":35}[grade]
	show_panel("loot" if d.phase=="won" and d.target!=3 else "result")

func choose(action):
	if action=="lab":
		lab()
	elif action=="kill":
		if screen=="play" or (screen=="lab" and previous=="play"):
			d.finish_now()
			finish_fight(true)
	elif action=="reset":
		reset_run()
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
	elif action.begins_with("fight"):
		begin(int(action.right(1)))
	elif action.begins_with("loot"):
		var id = int(action.right(1))
		if screen!="loot" or not id in d.offers():
			return
		d.equip(id)
		grown = d.ability(id>>1)[0]+"  Lv.%d"%d.ranks[id>>1]
		glow = 1.4
		last_hits = d.hits
		if options.size()==2:
			show_panel("next")
		else:
			var next = 3 if options.is_empty() else options.pop_front()
			d.start(next,false)
			show_panel("play")
	elif action.begins_with("next"):
		var n = int(action.right(1))
		options.erase(n)
		d.start(n,false)
		show_panel("play")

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
		d.step(dt*(0.5 if rate==0 else 1.0),move,held or contacts.values().has(0) or pending[0],pending[1],pending[2])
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
	grove()
	if screen=="play":
		battle()
	else:
		draw_rect(Rect2(-600,-500,2400,1700),Color("041019ce"))
		match screen:
			"lab": settings()
			"pick","next": hunt_menu()
			"loot": reward()
			"result": result()

func hunt_menu():
	label(576,61,"W I L D S P L I C E    /    0 4     +     COMBAT LAB",18,MINT)
	label(576,125,"CHOOSE YOUR PREY" if screen=="pick" else "NEXT HUNT",42)
	label(576,162,"Hunt all three. Grow one trait per victory." if screen=="pick" else grown+" equipped   /   Choose the next prey",21,MINT)
	for i in options.size():
		var n = options[i]
		var x = 576+(i-(options.size()-1)*0.5)*344
		var data = d.rules.prey[n]
		button(Rect2(x-159,196,318,302),("fight" if screen=="pick" else "next")+str(n))
		label(x,230,["01   /   ARMOURED","02   /   AIRBORNE","03   /   STEALTH"][n],16,HUES[n+1])
		creature(Vector2(x,308),n+1,7,clock+i)
		label(x,403,data.name,25)
		label(x,439,["Break the shell","Catch the dive","Track the shadow"][n],19,DIM)
		label(x,476,"+  "+d.rules.parts[int(data.loot[0])][0]+"   /   "+d.rules.parts[int(data.loot[1])][0],19,MINT)
	button(Rect2(477,525,198,48),"lab","COMBAT LAB")
	label(576,614,"Tap a card to hunt" if touch else ("D-pad   Select      A   Confirm      Start   Lab" if pad else "WASD   Move      Hold J   Attack      Space   Defend      K   Tail      Tab   Lab"),18,DIM)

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
	label(576,95,"HUNT COMPLETE" if d.phase=="won" else "HUNT ENDED",43,MINT if d.phase=="won" else RED)
	creature(Vector2(576,249),0,13,clock,d.gear,false,d.ranks)
	label(576,398,"%s    +    %s    +    %s"%[d.ability(0)[0],d.ability(1)[0],d.ability(2)[0]],25,GOLD)
	label(576,457,readout(),21)
	button(Rect2(333,510,230,64),"reset","NEW HUNT")
	button(Rect2(589,510,230,64),"retry","RETRY DUEL")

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
	label(737,563,readout(),19)
	label(737,597,"Tap a slot to swap. Use + to grow. Kill with F / Y.",18,DIM)

func battle():
	var h = d.hero
	var f = d.foe
	var r = Duel.WIDTH[d.kind]
	if d.phase in ["tell","strike"]:
		draw_line(d.origin,d.end,Color("ff594339"),r*2)
		var side = d.facing.orthogonal()*r
		for s in [-1,1]:
			draw_line(d.origin+side*s,d.end+side*s,RED,3)
		draw_line(d.origin,d.origin.lerp(d.end,1-d.timer/d.duration),RED,5)
		draw_circle(d.end,9,RED)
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
	var cue = {"tell":"DODGE","open":"EXPOSED","down":"ABSORB","strike":"!"}.get(d.phase,"")
	if cue!="":
		label(clampf(f.x,85,1067),maxf(115,f.y-54),cue,19,RED if d.phase=="tell" else GOLD)
	for e in d.effects:
		var k = 0.48-e[3]
		if k<0.16:
			match e[4]:
				"bolt","hook": draw_line(e[0],e[5],e[2],5)
				"pulse": draw_circle(e[0],20+1000*k,e[2],false,4)
				"bite":
					var a = e[0].angle_to_point(e[5])
					draw_arc(e[0],55+240*k,a-0.92,a+0.92,20,MINT,6)
		if e[1]!="":
			label(e[0].x,e[0].y-36-87*k,e[1],22,e[2])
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



