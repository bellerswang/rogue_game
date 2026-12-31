extends SceneTree
const Duel = preload("res://duel.gd")
var failed = false

func check(ok, msg):
	if not ok:
		push_error(msg)
		failed = true

func _init():
	call_deferred("run")

func run():
	var d = Duel.new()
	for mode in 3:
		d.start(0)
		d.gear[1] = 3 if mode==1 else 2
		d.origin = d.foe
		d.end = d.hero+Vector2.LEFT*50
		d.change("strike",0.24)
		for i in 20:
			d.step(1.0/60,Vector2.UP if mode==2 else Vector2.ZERO,false,i==0 and mode!=0,false)
		check(d.hits==int(mode==0),"charge / block / evade")
		if mode==1:
			check(d.dealt==28,"shell counter")
	for mask in 8:
		d.gear = [mask&1,2+((mask>>1)&1),4+((mask>>2)&1)]
		for n in 4:
			d.start(n)
			for frame in 3600:
				var dir = d.hero.direction_to(d.foe)
				d.step(1.0/60,dir,true,d.phase=="tell" and d.timer<0.13,true)
				if d.phase=="won":
					break
			check(d.phase=="won","unreachable %d %d"%[mask,n])
	d.start(0)
	d.hp = 1
	d.origin = d.foe
	d.end = d.hero
	d.change("strike",0.01)
	d.step(0.02,Vector2.ZERO,false,false,false)
	check(d.phase=="dead","death")
	var combo = Duel.new()
	combo.equip(0)
	combo.equip(5)
	combo.special()
	check(combo.dealt==0 and combo.shots.size()==1,"no instant hook damage")
	for i in 27:
		combo.step(1.0/60,Vector2.ZERO,false,false,false)
	check(combo.dealt==56,"hook bite and exposure")
	combo.start(0)
	combo.equip(1)
	combo.equip(2)
	combo.defend(Vector2.RIGHT)
	for i in 33:
		combo.step(1.0/60,Vector2.ZERO,false,false,false)
	check(combo.dealt==30,"wing shot")
	combo.start(0)
	combo.equip(3)
	combo.equip(4)
	combo.origin = combo.foe
	combo.end = combo.hero
	combo.change("strike",0.01)
	combo.step(0.02,Vector2.ZERO,false,true,false)
	check(combo.dealt==77,"pulse parry")
	var shot=Duel.new()
	shot.equip(1)
	shot.foe=shot.hero+Vector2.RIGHT*260
	shot.attack()
	check(shot.dealt==0,"no hitscan damage")
	shot.foe+=Vector2.UP*125
	for i in 18:
		shot.step(1.0/60,Vector2.ZERO,false,false,false)
	check(shot.dealt==0 and shot.shots.is_empty(),"moving target can evade shot")
	var scene = load("res://arena.tscn").instantiate()
	scene.save_enabled=false
	root.add_child(scene)
	await process_frame
	await physics_frame
	var start=scene.sites[0].p
	scene.roam(0.25)
	check(start!=scene.sites[0].p,"patrol movement")
	check(scene.seen.size()<scene.sites.size(),"unexplored locations hidden")
	scene.enter_site(0)
	scene.pointer(1,Vector2(200,320),true)
	scene.pointer(2,scene.KEYS[0],true)
	check(scene.contacts.size()==2,"simultaneous touch")
	scene.pointer(2,Vector2.ZERO,false)
	check(scene.contacts.size()==1,"release attack only")
	scene.lab()
	check(scene.contacts.is_empty(),"pause releases held inputs")
	scene.choose("part1")
	check(scene.d.gear[1]==3,"swap defence")
	scene.reset_run()
	for stage in range(1,5):
		check(scene.sites.size()==23 and scene.d.stage==stage,"stage generation")
		var gate=0
		for i in scene.sites.size():
			if scene.sites[i].code==9:
				gate=i
		scene.enter_site(gate)
		check(scene.screen=="map","sealed gate")
		for i in scene.sites.size():
			if scene.sites[i].code>=3:
				continue
			scene.enter_site(i)
			scene.choose("kill")
			check(scene.screen=="loot","loot")
			if scene.d.offers().has(2):
				scene.choose("loot2")
			else:
				scene.choose("bank")
		check(scene.evo==100 and scene.nests==2*((stage+1)%2),"evolution threshold")
		scene.enter_site(gate)
		check(scene.screen=="play" and scene.d.target==3,"guardian")
		scene.choose("kill")
		check(scene.cleared and scene.screen=="map","manual exit")
		scene.enter_site(gate)
		scene.choose("body1")
		check(scene.screen=="arrival","ascend")
		scene.choose("return")
	scene.reset_run()
	scene.start_trail()
	for remaining in [3,2,1]:
		check(scene.trail.size()==remaining,"rare trail progression")
		scene.pos=scene.trail[0]
		scene._physics_process(0.016)
	check(scene.screen=="cache","hidden reward")
	scene.choose("marrow")
	check(scene.d.extra==1 and scene.trail.is_empty(),"single use reward")
	scene.reset_run()
	check(scene.near==-1,"clear spawn")
	var sky=0
	var pool=0
	for i in scene.sites.size():
		if scene.sites[i].code==8:
			sky=i
		if scene.sites[i].code==10:
			pool=i
	scene.enter_site(sky)
	check(scene.screen=="map","secret sealed")
	scene.d.equip(2)
	scene.d.equip(2)
	scene.enter_site(sky)
	check(scene.screen=="secret","secret flight")
	scene.choose("sky")
	scene.choose("kill")
	check(scene.d.extra==1 and scene.sites[sky].done,"sky reward")
	scene.d.stage=2
	scene.d.equip(0)
	scene.enter_site(pool)
	scene.choose("mut0")
	check(scene.d.gene==0 and scene.sites[pool].done,"mutation")
	scene.save_file="user://ci-v5.cfg"
	scene.save_enabled=true
	scene.checkpoint()
	scene.d.extra=0
	scene.sites=[]
	check(scene.restore() and scene.sites.size()==23 and scene.d.extra==1 and scene.d.gene==0,"checkpoint")
	scene.save_enabled=false
	scene.d.equip(1)
	check(scene.d.gene==-1,"mutation released")
	scene.reset_run()
	scene.d.ranks=[4,4,1]
	check(not scene.d.fits(2) and scene.d.fits(3),"capacity")
	scene.reset_run()
	scene.previous="play"
	for panel in ["map","play","lab","loot","breakthrough","arrival","body","gene","secret","result","marsh","queen","volley","cache"]:
		if panel=="loot":
			scene.d.equip(2)
			scene.d.start(0)
		if panel=="arrival":
			scene.d.stage=2
			scene.d.frame=1
		if panel=="gene":
			scene.selected_gene=1
		if panel=="marsh":
			scene.seen=range(scene.sites.size())
		if panel=="queen":
			scene.duel(3,0)
		if panel=="volley":
			scene.d.start(2)
			scene.d.marks=[scene.d.hero,scene.d.hero+Vector2.UP*108,scene.d.hero+Vector2.DOWN*108]
			scene.d.change("strike",0.54)
			scene.d.timer=0.4
		scene.show_panel({"marsh":"map","queen":"play","volley":"play"}.get(panel,panel))
		if panel=="play":
			scene.d.origin=scene.d.foe
			scene.d.end=scene.d.hero
			scene.d.change("tell",1.0)
		await process_frame
		if DisplayServer.get_name() != "headless":
			await RenderingServer.frame_post_draw
			var img = root.get_texture().get_image()
			img.resize(576,324)
			print("SHOT_"+panel+"="+Marshalls.raw_to_base64(img.save_jpg_to_buffer(0.72)))
	print("LAB_PASS" if not failed else "FAILED")
	quit(int(failed))
