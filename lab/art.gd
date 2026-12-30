extends Node2D
# Pixel silhouettes. All anatomy is visual only.
const FORMS = [
	["    aa      aa   ","   abba    abba  ","   abbaaaaabba   ","  abbbbbbbbbba  ","  abccbbbbccba  ","  ab00bbbb00ba  ","   abbbccbbba   ","    aaaaaaaa    ","   abbcddcbba   ","  abbccddcc bba ","  aabbbbbbbbaa  ","   abba  abba   ","   aaa    aaa   "],
	["  aa        aa  ","  aba      aba  ","   aba    aba   "," a aaaaaaaa a   "," abaabbbbaaba   ","  abcbddbcba    "," aabcbddbcbaa   ","a abcbddbcba a  "," aabbbbbbbbaa   ","a aaaaaaaaaa a  "," abbdabbad bba  "," aaba0000abaa   ","    aaaaaa      "],
	["a              a","ba            ab","aba  a    a  aba","abba ab  ba abba","abbbaaabbaabb bba","abbcbbbbbbbbcbba","abcbbdbbbbdbbcba","abbaaabbbbaaabba","aba  abddba  aba","aa    abba    aa","a     a  a     a"],
	["         aaaa   ","    a   abccba  ","   aba abba aba ","   acbabbba aa  "," aaacbbbbba     ","abbbccbcbba aa  ","aabbbbbbbbaaba  ","  abbbbbbbbaa   "," aabaaaaaaba    ","abbbdbbbbd bba  ","abbbbbbbbbbbba  "," aaaaaaaaaaaa   "]]
const HUES = [Color("57e5bb"),Color("ff9562"),Color("b49aff"),Color("e7d25d")]
func creature(p:Vector2,id:int,z:float,t:float,gear:Array=[],boss=false):
	var hue = HUES[id] if not boss else Color("ff547d")
	var palette = {"a":Color("09101c"),"b":hue,"c":hue.darkened(0.37),"d":Color("fffbdc"),"0":Color("182338")}
	var bob = round(sin(t*5)*0.5)*z
	draw_set_transform(p.round(),0,Vector2(z,z))
	draw_rect(Rect2(-7,5,14,2),Color("07141b9a"))
	draw_rect(Rect2(-5,7,10,1),Color("07141b77"))
	draw_set_transform(p.round()+Vector2(0,bob),0,Vector2(z,z))
	if id==0:
		var tail = Color("ffcb75")
		for i in 6:
			draw_rect(Rect2(-7-i,3-round(i*0.65),2,2),tail)
		if gear[2]==5:
			draw_rect(Rect2(-13,-4,1,5),tail)
			draw_rect(Rect2(-12,-4,2,1),tail)
		else:
			draw_rect(Rect2(-14,-3,4,4),tail)
			draw_rect(Rect2(-13,-2,2,2),Color.WHITE)
		for side in [-1,1]:
			if gear[1]==2:
				for i in 4:
					draw_rect(Rect2(side*(6+i*2)-1,-2-i+round(sin(t*8)),2,6-i),Color("a2deff"))
			else:
				draw_rect(Rect2(6*side-2,-3,4,8),Color("5291b1"))
				draw_rect(Rect2(7*side-1,-3,2,5),Color("b1e5ef"))
	var rows = FORMS[id]
	for y in rows.size():
		for x in rows[y].length():
			var ch = rows[y][x]
			if palette.has(ch):
				draw_rect(Rect2(x-8,y-7,1.02,1.02),palette[ch])
	if id==0:
		for s in [-1,1]:
			if gear[0]==0:
				draw_rect(Rect2(2*s-1,0,1,2),Color.WHITE)
			else:
				draw_rect(Rect2(3*s-1,-9,2,4),Color("ffcf72"))
				draw_rect(Rect2(2*s-1,-10,2,2),Color("fff5c4"))
	if boss:
		for i in 3:
			draw_rect(Rect2(-5+i*4,-11,2,4),Color("ffe099"))
		draw_rect(Rect2(-5,-8,10,2),Color("ffe099"))
	draw_set_transform(Vector2.ZERO,0)

func grove():
	draw_rect(Rect2(-500,-400,2300,1500),Color("091c26"))
	for y in 13:
		for x in 26:
			var v = (x*73+y*127+x*y*53)%17
			var p = Vector2(4+x*44,66+y*44)
			draw_rect(Rect2(p,Vector2(43,43)),Color("122e36").lightened(v*0.002))
			if v<4:
				draw_rect(Rect2(p+Vector2(8,12),Vector2(8,3)),Color("214148"))
				draw_rect(Rect2(p+Vector2(18,9),Vector2(4,3)),Color("28494a"))
	for i in 78:
		var p = Vector2((i*179)%1152,80+(i*43)%38 if i%2 else 443+(i*31)%89)
		for j in 3:
			var q = p+Vector2(j*8,-(i*j)%9)
			draw_rect(Rect2(q,Vector2(12,22)),Color("0e2429"))
			draw_rect(Rect2(q,Vector2(8,14)),Color("266057" if i%3 else "264857"))
			draw_rect(Rect2(q,Vector2(4,4)),Color("55ae89" if i%5 else "ffbf78"))
	draw_rect(Rect2(42,103,1068,337),Color("41716f"),false,2)
	for r in [86,94,158]:
		draw_arc(Vector2(576,271),r,0,TAU,64,Color("275058"),2)
	for i in 8:
		var u = Vector2.RIGHT.rotated(i*PI/4)
		draw_line(Vector2(576,271)+u*97,Vector2(576,271)+u*115,Color("326269"),4)


