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
	var scene = load("res://arena.tscn").instantiate()
	root.add_child(scene)
	await process_frame
	await physics_frame
	for panel in ["pick","play","lab","loot","result"]:
		scene.show_panel(panel)
		await process_frame
		if DisplayServer.get_name() != "headless":
			await RenderingServer.frame_post_draw
		if DisplayServer.get_name() != "headless":
			var img = root.get_texture().get_image()
			img.resize(576,324)
			print("SHOT_"+panel+"="+Marshalls.raw_to_base64(img.save_jpg_to_buffer(0.72)))
	print("LAB_PASS" if not failed else "FAILED")
	quit(int(failed))

