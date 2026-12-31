extends RefCounted
# Combat has no scene or input dependencies. Coordinates are arena pixels.
const FIELD = Rect2(66,126,1020,291)
const CONTACT = 45.0
const WIDTH = [54.0,41.0,72.0]
var rules = JSON.parse_string(FileAccess.get_file_as_string("res://rules.json"))
var stage = 1
var frame = 0
var gene = -1
var mutation = 0
var essence = 0
var extra = 0
var threshold = 100
var shots=[]
var marks=[]
var shake=0.0
var flash=0.0
var recoil=Vector2.ZERO
var bites=0
var chain_time=0.0
var strikes = 0
var marsh = false

func capacity():
	return mini(15,9+4*(stage-1))+extra

func load_of(levels,body):
	return levels[0]+levels[1]+levels[2]+[0,3,2,1][body]

func fits(id):
	return load_of(preview(id)[1],frame)<=capacity()

func tune(n,elite,progress):
	marsh = stage%2==0
	prey = rules.prey[n].duplicate(true)
	if marsh:
		var variant = rules.marsh[n]
		prey.name = variant[0]
		prey.hint = variant[1]
		prey.loot = variant[2]
		if n==1:
			prey.damage += 4
	var depth = stage-1
	var scale_hp = (1+0.42*depth+0.06*depth*depth)*(1+0.07*progress)
	var scale_break = (1+0.25*depth+0.028*depth*depth)*(1+0.04*progress)
	if n==3:
		scale_break *= 1.55
	if elite>0:
		scale_hp *= 1.4
		scale_break *= 1.25
		prey.name = ["","SWIFT ","SAVAGE "][elite]+prey.name
		if elite==1:
			prey.speed *= 1.36
		else:
			prey.damage *= 1.4
	prey.hp = roundi(prey.hp*scale_hp)
	life = prey.hp
	threshold = roundi(100*scale_break)
	prey.damage = roundi(prey.damage*(1+0.15*depth+0.025*depth*depth))
	prey.tell *= maxf(0.69,1-0.04*depth)

var ranks = [0,0,0]
var primed = 0.0
var recovery = 35
var gear = [0,2,4]
var target = 0
var prey
var kind = 0
var hero: Vector2
var foe: Vector2
var origin: Vector2
var end: Vector2
var facing: Vector2
var hp = 120
var life = 0
var stagger = 0
var phase = ""
var timer = 0.0
var duration = 0.0
var cd = [0.0,0.0,0.0]
var dash_left = 0.0
var dash_dir = Vector2.ZERO
var safe = 0.0
var guard = 0.0
var elapsed = 0.0
var hits = 0
var dealt = 0
var immortal = false
var effects = []
var rounds = 0
var broken = false
var freeze = 0.0

func _init():
	start(0)

func start(index:int, fresh=true):
	shots.clear()
	marks.clear()
	shake=0
	flash=0
	recoil=Vector2.ZERO
	target = index
	threshold = 100
	strikes = 0
	bites=0
	chain_time=0.0
	marsh = false
	prey = rules.prey[index]
	kind = index % 3
	hero = Vector2(399,271)
	foe = Vector2(765,271)
	facing = Vector2.LEFT
	origin = foe
	end = hero
	if fresh:
		hp = 120
		elapsed = 0
		hits = 0
		dealt = 0
	else:
		hp = mini(120,hp+recovery)
	primed = 0
	life = int(prey.hp)
	rounds = 0
	stagger = 0
	cd = [0.0,0.0,0.0]
	dash_left = 0
	guard = 0
	safe = 0
	freeze = 0
	effects.clear()
	broken = false
	change("stalk",1.25)

func change(state:String,seconds:float):
	phase = state
	timer = seconds
	duration = seconds

func bound(p:Vector2) -> Vector2:
	return p.clamp(FIELD.position,FIELD.end)

func ability(i:int):
	var spec = rules.parts[gear[i]].duplicate()
	if ranks[i]==0 and gear[i]%2==0:
		spec[0] = ["Bite","Roll","Spark"][i]
	return spec

func offers():
	var ids = []
	for raw in prey.loot:
		var id = int(raw)
		if (gear[id>>1]!=id or ranks[id>>1]<5) and fits(id):
			ids.append(id)
	for i in 3:
		if ranks[i]>0 and ranks[i]<5 and not gear[i] in ids and fits(gear[i]):
			ids.append(gear[i])
			break
	return ids

func preview(id:int):
	var slot = id>>1
	var parts = gear.duplicate()
	var levels = ranks.duplicate()
	levels[slot] = mini(5,levels[slot]+1) if parts[slot]==id else 1
	parts[slot] = id
	return [parts,levels]

func equip(id:int):
	if not fits(id):
		return
	if gene==gear[id>>1] and gene!=id:
		gene = -1
	var state = preview(id)
	gear = state[0]
	ranks = state[1]
	cd[id>>1] = 0
	primed = 0

enum Link { NONE, BITE, SHOT, BLAST }
func combo(parts,levels):
	if levels[0] and levels[2] and parts[0]==0 and parts[2]==5:
		return Link.BITE
	if levels[0] and levels[1] and parts[0]==1 and parts[1]==2:
		return Link.SHOT
	if levels[1] and levels[2] and parts[1]==3 and parts[2]==4:
		return Link.BLAST
	return Link.NONE

func power(id:int,level:int):
	var scale_power = 1+sqrt(essence)*0.09
	if gene==id:
		scale_power *= 1.5 if mutation==0 else 0.8
	return roundi(rules.growth[id][level]*scale_power)

func finish_now():
	if phase not in ["won","dead"]:
		life = 0
		freeze = 0
		change("won",0)

func fx(where:Vector2,msg:String,color:String,style="",dest=Vector2.ZERO):
	effects.append([where,msg,Color(color),0.48,style,dest])

func concealed():
	return kind == 2 and phase == "stalk"

func flying():
	return kind == 1 and phase in ["stalk","tell"]

func damage(amount:int,poise:int,stun=0.0):
	shake=maxf(shake,clampf(amount*0.12,2.2,6.0))
	flash=0.11
	recoil=hero.direction_to(foe)*minf(10,amount*0.35)
	fx(foe,"","fff4ac","impact")
	var old = life
	life = maxi(0,life-amount)
	dealt += old-life
	stagger = mini(threshold,stagger+poise)
	fx(foe,"-%d"%amount,"fff6d5")
	freeze = 0.045
	if stagger >= threshold or life == 0:
		broken = stagger >= threshold
		change("down",1.5)
	elif stun > 0:
		change("open",stun)

func attack():
	var dist = hero.distance_to(foe)
	var ranged = gear[0] == 1
	var spec = ability(0)
	cd[0] = rules.interval * (1.32 if ranged else 1.0)
	var tip = hero+hero.direction_to(foe)*minf(dist,spec[2])
	if not ranged:
		fx(hero,"","8efbe0","bite",tip)
	if dist > spec[2] or concealed() or (flying() and not ranged):
		fx(hero,"HIDDEN" if concealed() else ("AIR" if flying() and not ranged else "CLOSER"),"ffcf80")
		return
	if ranged:
		launch(false)
		return
	resolve_hit(false)

func resolve_hit(ranged:bool):
	var frontal = kind == 0 and phase != "open" and facing.dot(foe.direction_to(hero)) > 0.3
	if frontal and not ranged and primed<=0:
		fx(foe,"SHELL","ffc069")
		damage(4+3*ranks[0],4+3*ranks[0])
	else:
		var bonus = 0
		if not ranged:
			bites=(bites+1) if chain_time>0 else 1
			chain_time=maxf(1.0,rules.interval*2)
			if bites==3:
				bites=0
				bonus=roundi(power(gear[0],ranks[0])*0.65)
				fx(foe,"CRUSH","ffd579","slam")
		strikes += 1
		if frame==1 and strikes%3==0:
			bonus += power(gear[0],ranks[0])
			fx(hero,"TWIN","ffd179")
		if primed>0:
			bonus += power(2,ranks[1])
			primed = 0
			fx(hero,"DIVE +%d"%bonus,"9ceaff")
		if phase=="open" and ranks[0]>0 and not ranged:
			hp = mini(120,hp+4)
			fx(hero,"+4 HP","67ffc5")
		damage(power(gear[0],ranks[0])+bonus+(5 if phase=="open" else 0),17 if phase=="open" else 8)

func defend(move:Vector2):
	cd[1] = ability(1)[2]
	if gear[1] == 2:
		dash_left = rules.dash
		if ranks[1]>0:
			primed = 2.0
		dash_dir = move.normalized() if move.length()>0.1 else foe.direction_to(hero)
		safe = rules.immune
	else:
		guard = rules.immune+0.12

func special():
	var hook = gear[2] == 5
	var reach = 410 if hook else 180
	if not hook:
		fx(hero,"","ffd179","pulse")
	if hero.distance_to(foe)>reach:
		fx(hero,"CLOSER","ffcf80")
		cd[2] = 0.25
		return
	cd[2] = ability(2)[2]
	if hook:
		launch(true)
	else:
		resolve_tail(false)

func resolve_tail(hook:bool):
	if hook:
		foe = bound(hero+hero.direction_to(foe)*66)
	damage(roundi(power(gear[2],ranks[2])*(1.75 if frame==2 else 1.0)),32 if (hook and flying()) or (not hook and concealed()) else 21,0.78+0.22*ranks[2])

	if hook and phase!="down" and combo(gear,ranks)==Link.BITE:
		attack()
		cd[0] = 0

func launch(hook:bool):
	var velocity=1080.0 if hook else 1320.0
	var travel=maxf(0.09,hero.distance_to(foe)/velocity)
	var mid=hero.lerp(foe,0.5)
	var curvature=hero.direction_to(foe).orthogonal()
	var bend=curvature*minf(95,hero.distance_to(foe)*0.38)
	if (mid+bend).y<110 or (mid+bend).y>426:
		bend=-bend
	shots.append({"p":hero,"start":hero,"control":mid+bend,"goal":foe,"age":0.0,"time":travel,"hook":hook,"trail":[hero]})

func fly(dt):
	for i in range(shots.size()-1,-1,-1):
		var shot=shots[i]
		shot.age+=dt
		var old=shot.p
		var ratio=minf(shot.age/shot.time,1)
		shot.p=shot.start.bezier_interpolate(shot.control,shot.control,shot.goal,ratio)
		shot.trail.append(shot.p)
		if shot.trail.size()>10:
			shot.trail.pop_front()
		var hit=Geometry2D.get_closest_point_to_segment(foe,old,shot.p).distance_to(foe)<=32
		if hit and (shot.hook or not concealed()):
			shots.remove_at(i)
			if shot.hook:
				fx(foe,"","ffd179","return",hero)
				resolve_tail(true)
			else:
				resolve_hit(true)
			if phase=="down":
				shots.clear()
				return
		elif ratio>=1:
			fx(shot.p,"MISS","f1b574")
			shots.remove_at(i)

func step(dt:float,move:Vector2,fire:bool,dodge:bool,skill:bool):
	shake=move_toward(shake,0.0,dt*36)
	flash=maxf(0,flash-dt)
	recoil=recoil.move_toward(Vector2.ZERO,dt*74)
	for e in effects:
		e[3] -= dt
	while effects.size() and effects[0][3]<=0:
		effects.pop_front()
	if phase in ["dead","won"]:
		return
	if freeze>0:
		freeze -= dt
		if dodge and cd[1]<=0:
			defend(move)
		return
	elapsed += dt
	chain_time=maxf(0.0,chain_time-dt)
	primed = maxf(0,primed-dt)
	for i in 3:
		cd[i] = maxf(0,cd[i]-dt*((0.8 if mutation==0 else 1.65) if gear[i]==gene else 1.0))
	timer -= dt
	safe = maxf(0,safe-dt)
	guard = maxf(0,guard-dt)
	if dodge and cd[1]<=0:
		defend(move)
	if dash_left>0:
		hero = bound(hero+dash_dir*minf(dt,dash_left)*840)
		dash_left -= dt
		if dash_left<=0 and phase!="down" and combo(gear,ranks)==Link.SHOT:
			attack()
			cd[0] = 0
	elif guard<=0:
		hero = bound(hero+move.limit_length()*rules.speed*dt)
	if phase=="down":
		if hero.distance_to(foe)<100 or timer<=0:
			change("won",0)
		return
	fly(dt)
	if phase=="down":
		return
	if guard<=0 and dash_left<=0:
		if skill and cd[2]<=0:
			special()
		if fire and cd[0]<=0 and phase!="down":
			attack()
	if phase=="down":
		return
	match phase:
		"stalk":
			facing = foe.direction_to(hero)
			if foe.distance_to(hero)>[90,190,145][kind]:
				foe = foe.move_toward(hero,prey.speed*dt)
			if timer<=0:
				origin = foe
				marks.clear()
				end = bound(foe+facing*435)
				if kind==1:
					end=hero
				elif kind==2:
					end=foe
					marks=[hero]
					for side in [-1,1]:
						marks.append(bound(hero+facing.orthogonal()*125*side+facing*55))
				change("tell",prey.tell*rules.windup)
		"tell":
			if timer<=0:
				change("strike",[0.24,0.30,0.54][kind])
		"strike":
			var before = foe
			var t=clampf(1-timer/duration,0,1)
			var contact=false
			if kind==0:
				foe=origin.lerp(end,t*t)
				contact=Geometry2D.get_closest_point_to_segment(hero,before,foe).distance_to(hero)<=WIDTH[0]
			elif kind==1:
				foe=origin.lerp(end,t)
				if timer<=0:
					contact=hero.distance_to(end)<=84
					fx(end,"","ff9467","slam")
					shake=maxf(shake,3)
			else:
				for i in marks.size():
					var at=0.3+0.11*i
					var age=duration-timer
					if age>=at and age-dt<at:
						fx(marks[i],"","e5a1ff","splash")
						if marks[i].distance_to(hero)<=61:
							contact=true
			if safe<=0 and contact:
				if guard>0:
					guard = 0
					fx(hero,"PARRY","89ffca")
					var counter = power(3,ranks[1])
					if combo(gear,ranks)==Link.BLAST:
						counter += power(4,ranks[2])
						fx(hero,"","ffd179","pulse")
					damage(counter,45,1.42)
					return
				if not immortal:
					hp = maxi(0,hp-int(prey.damage))
				hits += 1
				shake=8
				fx(hero,"","ff704f","impact")
				safe = 0.65
				fx(hero,"-%d"%int(prey.damage),"ff817c")
				freeze = 0.07
				if hp==0:
					change("dead",0)
					return
			if timer<=0:
				change("open",0.82 if marsh and kind==0 else 1.22)
		"open":
			if timer<=0:
				rounds += 1
				if target==3:
					kind = rounds%3
				change("stalk",1.05)
	if phase not in ["strike","tell"] and dash_left<=0 and hero.distance_to(foe)<CONTACT:
		var away = foe.direction_to(hero)
		if away==Vector2.ZERO:
			away = Vector2.RIGHT
		hero = bound(foe+away*CONTACT)
		foe = bound(hero-away*CONTACT)

