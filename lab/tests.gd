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
	check(combo.dealt==56,"hook bite and exposure")
	combo.start(0)
	combo.equip(1)
	combo.equip(2)
	combo.defend(Vector2.RIGHT)
	for i in 14:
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
	var scene = load("res://arena.tscn").instantiate()
	root.add_child(scene)
	await process_frame
	await physics_frame
	scene.begin(0)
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
	scene.choose("fight1")
	scene.lab()
	scene.choose("kill")
	check(scene.screen=="loot" and scene.grade=="LAB","lab instant kill")
	scene.choose("loot2")
	scene.choose("next0")
	scene.choose("kill")
	check(scene.d.offers().has(2),"grow previous wings")
	scene.choose("loot2")
	check(scene.d.ranks==[0,2,0],"paired wings")
	scene.choose("kill")
	scene.choose("loot2")
	check(scene.d.target==3 and scene.d.ranks[1]==3,"max wings")
	scene.choose("kill")
	check(scene.screen=="result","skip boss")
	scene.d.equip(3)
	check(scene.d.ranks[1]==1 and scene.d.gear[1]==3,"shell replaces wings")
	scene.reset_run()
	scene.choose("fight0")
	for n in 3:
		check(scene.d.target==n,"route order")
		scene.d.damage(500,100)
		scene.d.timer=0
		scene.d.freeze=0
		scene._physics_process(0.02)
		check(scene.screen=="loot","absorption")
		scene.choose("loot"+str(int(scene.d.prey.loot[0])))
		if n==0:
			scene.choose("next1")
	check(scene.d.target==3,"boss unlocked")
	scene.reset_run()
	for panel in ["pick","play","lab","loot","result"]:
		if panel=="loot":
			scene.d.equip(2)
			scene.options=[2]
		scene.show_panel(panel)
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
