extends Node2D

const HABITATS = preload("res://bg.png")
const BESTIARY = preload("res://mobs.png")
const RELICS = preload("res://icons.png")
var body_preview = -1
var silhouette = 0
var swamp_art = false
var art_time = 0.0

func stamp(tex:Texture2D, grid:Vector2i, index:int, rect:Rect2, tint=Color.WHITE):
	var cell = tex.get_size()/Vector2(grid)
	var from = Vector2(index%grid.x,floori(float(index)/grid.x))*cell
	draw_texture_rect_region(tex,rect,Rect2(from,cell).grow(-2),tint)

func relic(p:Vector2, index:int, size:float):
	stamp(RELICS,Vector2i(3,3),index,Rect2(p-Vector2.ONE*size/2,Vector2.ONE*size))

func habitat(rect:Rect2):
	draw_rect(Rect2(-900,-600,3100,2000),Color("071923"))
	stamp(HABITATS,Vector2i(1,2),int(swamp_art),rect,Color("dbe6f4"))
	for i in 28:
		var pt = rect.position+Vector2((i*177)%1152,rect.size.y*(0.5+0.45*sin(i*28.14+art_time*0.38)))
		var c = Color("9ef5ff" if swamp_art else "fff79b")
		c.a=0.35+0.29*sin(i+art_time*1.74)
		draw_rect(Rect2(pt,Vector2(3,3)),c)
		c.a*=0.22
		draw_circle(pt,6,c)

func grove():
	habitat(Rect2(0,80,1152,407))
	draw_rect(Rect2(42,103,1068,337),Color("f9e4a838"),false,2)

func creature(p:Vector2,id:int,z:float,t:float,gear:Array=[],boss=false,ranks=[0,0,0]):
	var bob = round(sin(t*4)*z*0.52)
	var unit = z*(1.1 if boss else 1.0)
	draw_set_transform(p,0,Vector2(unit,unit*0.27))
	draw_circle(Vector2(0,24),8,Color("03151aba"))
	draw_set_transform(p.round()+Vector2(0,bob),0,Vector2(unit,unit))
	if id>0:
		var n = (4 if swamp_art else 0)+(3 if boss else id-1)
		var size = 20.0 if boss else 19.0
		stamp(BESTIARY,Vector2i(4,2),n,Rect2(-size/2,-size/2,size,size))
	else:
		var body=body_preview if body_preview>=0 else silhouette
		var back=ranks[1]
		if back>0:
			for side in [-1,1]:
				if gear[1]==2:
					if back==1 and side<0:
						continue
					var length=7+minf(back,5)*1.35
					var origin=p.round()+Vector2(4*side*unit,bob)
					draw_set_transform(origin,side*0.13*sin(t*6),Vector2(-side*unit,unit))
					var src=RELICS.get_size()
					var feather=Rect2(src*Vector2(0.011,0.70),src*Vector2(0.145,0.16))
					draw_texture_rect_region(RELICS,Rect2(-length,-length*0.82,length,length),feather,Color("ffda80") if back>=3 else Color("c5eaff"))
					draw_set_transform(p.round()+Vector2(0,bob),0,Vector2(unit,unit))
				else:
					var shell=Color("ca4e31")
					for j in range(3+back):
						var q=Vector2(side*(6+sin(j*0.45)*2),j*1.4-3)
						draw_circle(q,2.9,Color("421d2b"))
						draw_circle(q,2.35,shell)
						draw_circle(q+Vector2(0,-1),1,Color("ffbd55"))
		tendril(-1,gear[2],ranks[2],t)
		if body==2:
			tendril(1,gear[2],ranks[2],t+PI)
		if body==1:
			stamp(RELICS,Vector2i(3,3),0,Rect2(1,-9,12,12))
		relic(Vector2.ZERO,0,17)
		if body==3:
			draw_rect(Rect2(-3,3,6,2),Color("384f72"))
			draw_rect(Rect2(-2,4,4,2),Color("83a8d1"))
			draw_rect(Rect2(-1,3,2,2),Color("ffdc89"))
		for side in [-1,1]:
			if gear[0]==0 and ranks[0]>0:
				var x=side*1.35
				draw_colored_polygon(PackedVector2Array([Vector2(x-0.58,0),Vector2(x+0.58,0),Vector2(x,1.2+0.45*ranks[0])]),Color("fffbe1"))
			elif gear[0]==1:
				for i in ranks[0]:
					var x=side*(1.1+i*1.25)
					var y=-5+0.36*i
					draw_colored_polygon(PackedVector2Array([Vector2(x-1,y),Vector2(x+1,y),Vector2(x+side*0.65,y-4)]),Color("ff8053"))
					draw_rect(Rect2(x-0.3,y-3,0.75,2),Color("fff0a2"))
	draw_set_transform(Vector2.ZERO,0)

func tendril(side:int,id:int,level:int,t:float):
	var tip=Vector2.ZERO
	for j in range(7+level):
		tip=Vector2(side*(4+j),5-0.052*j*j+sin(t*4+j*0.42)*j*0.15)
		draw_circle(tip,1.45,Color("5a351d"))
		draw_circle(tip,1.12,Color("f8b34c"))
	if id==5:
		draw_arc(tip+Vector2(0,-1.7),2.1,-3.5,1.7,12,Color("fce5af"),1.25)
	elif level>0:
		draw_circle(tip,1.6+0.35*level,Color("e36b26"))
		draw_circle(tip,1.1+0.29*level,Color("ffda57"))
		draw_circle(tip,0.82,Color.WHITE)
