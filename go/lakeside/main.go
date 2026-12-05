//go:build js && wasm

// High-density seasonal lakeside LED-matrix simulation (summer, autumn & winter)
// with center-outward uneven spreading transitions, vivid reference palettes,
// living water light reflections, wind-animated seasonal shadows, butterflies & insects,
// swimming & jumping koi, and layered weeping willow foliage.
package main

import (
	"math"
	"syscall/js"
)

const (
	LoopSec = 36.0
	FPS     = 30.0
	TAU     = math.Pi * 2.0
	LUTSize = 1024
)

type rgb [3]float64

type seasonLUTEntry struct {
	w           [3]float64
	leafage     float64
	snowfall    float64
	litter      float64
	sunStrength float64
	skyTop      rgb
	skyHorizon  rgb
	farHill     rgb
	farTree     rgb
	waterFar    rgb
	waterNear   rgb
	grassLit    rgb
	grassShade  rgb
	leafStops   [16]rgb
}

// Reference-matched vivid palettes: luminous teal lake in both summer & autumn,
// fiery crimson/orange/gold autumn canopy, warm golden-olive autumn meadow, crisp twilight winter.
var (
	skyTop     = [3]rgb{{78, 134, 180}, {122, 136, 118}, {50, 68, 96}}
	skyHorizon = [3]rgb{{202, 224, 206}, {214, 218, 166}, {150, 174, 202}}
	cloudLit   = [3]rgb{{240, 244, 232}, {248, 236, 198}, {190, 206, 224}}
	cloudShade = [3]rgb{{150, 180, 196}, {168, 166, 146}, {116, 134, 158}}
	farHill    = [3]rgb{{76, 118, 112}, {104, 112, 84}, {84, 102, 124}}
	farTree    = [3]rgb{{24, 54, 38}, {48, 66, 36}, {38, 50, 66}}
	// Keep lake rich cyan-teal in summer & autumn (matching reference!) before turning cold slate in winter.
	waterFar   = [3]rgb{{38, 112, 134}, {44, 122, 136}, {50, 72, 98}}
	waterNear  = [3]rgb{{22, 82, 106}, {26, 86, 104}, {32, 52, 78}}
	grassLit   = [3]rgb{{118, 166, 48}, {198, 184, 58}, {198, 214, 232}}
	grassShade = [3]rgb{{36, 70, 26}, {54, 66, 28}, {116, 134, 160}}
	beamCol    = [3]rgb{{248, 242, 204}, {252, 230, 178}, {186, 204, 228}}

	barkLit   = rgb{52, 36, 26}
	barkMid   = rgb{30, 20, 15}
	barkDark  = rgb{14, 9, 8}
	seatLit   = rgb{192, 148, 98}
	seatDark  = rgb{78, 52, 34}
	snowLit   = rgb{220, 232, 246}
	snowShade = rgb{136, 156, 184}

	// 4-stop lush foliage ramps (deep shadow -> rich mid -> sunlit -> glowing highlight).
	leafSummer = [4]rgb{{14, 40, 20}, {44, 96, 28}, {108, 162, 44}, {190, 222, 84}}
	leafAutumn = [4]rgb{{62, 18, 12}, {154, 40, 16}, {226, 108, 26}, {252, 202, 74}}
	leafWinter = [4]rgb{{38, 44, 54}, {70, 80, 96}, {118, 130, 150}, {178, 192, 214}}
)

type leafParticle struct {
	u0, v0, speed, sway, drift, phase, hue float64
	big                                    bool
}

type flakeParticle struct {
	u0, v0, speed, amp, k, phase float64
	big                          bool
}

type fishAgent struct {
	cu, cv, rx, ry, speedK, phase, size float64
	col, finCol                         rgb
}

type butterflyAgent struct {
	cu, cv, rx, ry, speedK, phase, flapHz float64
	wingCol, edgeCol                      rgb
}

type insectAgent struct {
	cu, cv, rx, ry, speedK, phase float64
	firefly                       bool
}

type frond struct {
	ax, ay, len, phase, width, sunBias float64
	back                               bool
}

type reed struct {
	x     int
	h     float64
	phase float64
}

type sim struct {
	pw, ph       int
	lut          [LUTSize]seasonLUTEntry
	buf          []float64
	rgba         []uint8
	farHills     []float64
	farHeights   []float64
	shoreY       []float64
	woodMask     []uint8
	woodAlpha    []float64
	woodTopEdge  []uint8
	barkTex      []float64
	canopyBackD  []float64
	canopyBackL  []float64
	canopyBackH  []float64
	canopyFrontD []float64
	canopyFrontL []float64
	canopyFrontH []float64
	spreadDelay  []float64
	sunGlowMap   []float64
	beamMap      []float64
	glareMap     []float64
	sunSpotMap   []float64
	canopyShMap  []float64
	litterMap    []float64
	swayRow      []int
	fronds       []frond
	reeds        []reed
	leaves       [135]leafParticle
	flakes       [190]flakeParticle
	fishes       [6]fishAgent
	butterflies  [6]butterflyAgent
	insects      [14]insectAgent
}

func ihash(x, y int) float64 {
	h := uint32(x)*374761393 + uint32(y)*668265263
	h = (h ^ (h >> 13)) * 1274126177
	h ^= h >> 16
	return float64(h&0x00ffffff) / float64(0x01000000)
}

func fract(x float64) float64 {
	return x - math.Floor(x)
}

func vnoise(x, y float64) float64 {
	ix := math.Floor(x)
	iy := math.Floor(y)
	fx := x - ix
	fy := y - iy
	ux := fx * fx * (3 - 2*fx)
	uy := fy * fy * (3 - 2*fy)
	x0, y0 := int(ix), int(iy)
	a := ihash(x0, y0)
	b := ihash(x0+1, y0)
	c := ihash(x0, y0+1)
	d := ihash(x0+1, y0+1)
	return a + (b-a)*ux + (c-a)*uy + (a-b-c+d)*ux*uy
}

func fbm(x, y float64) float64 {
	return vnoise(x, y)*0.55 + vnoise(x*2.1+7.3, y*2.1+3.1)*0.30 + vnoise(x*4.4+1.9, y*4.4+9.7)*0.15
}

func clamp(v, lo, hi float64) float64 {
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
}

func smoothstep(e0, e1, x float64) float64 {
	t := clamp((x-e0)/(e1-e0), 0, 1)
	return t * t * (3 - 2*t)
}

func lerp(a, b, t float64) float64 {
	return a + (b-a)*t
}

func mixRGB(a, b rgb, t float64) rgb {
	return rgb{a[0] + (b[0]-a[0])*t, a[1] + (b[1]-a[1])*t, a[2] + (b[2]-a[2])*t}
}

func blend3(w [3]float64, table [3]rgb) rgb {
	return rgb{
		w[0]*table[0][0] + w[1]*table[1][0] + w[2]*table[2][0],
		w[0]*table[0][1] + w[1]*table[1][1] + w[2]*table[2][1],
		w[0]*table[0][2] + w[1]*table[1][2] + w[2]*table[2][2],
	}
}

func blendScalar(w, v [3]float64) float64 {
	return w[0]*v[0] + w[1]*v[1] + w[2]*v[2]
}

func leafRamp(w [3]float64, light float64) rgb {
	t := clamp(light, 0, 1) * 3.0
	i := int(t)
	if i >= 3 {
		i = 2
	}
	f := t - float64(i)
	c0 := blend3(w, [3]rgb{leafSummer[i], leafAutumn[i], leafWinter[i]})
	c1 := blend3(w, [3]rgb{leafSummer[i+1], leafAutumn[i+1], leafWinter[i+1]})
	return mixRGB(c0, c1, f)
}

// Calm 36s seasonal loop: unhurried seasonal holds + slow organic radial spread.
func seasonsAt(t float64) [3]float64 {
	s := math.Mod(math.Mod(t, LoopSec)+LoopSec, LoopSec)
	toAutumn := smoothstep(3.5, 7.2, s)
	toWinter := smoothstep(15.5, 19.2, s)
	wrapSummer := smoothstep(27.5, 31.5, s)

	summer := (1 - toAutumn) + wrapSummer
	autumn := toAutumn * (1 - toWinter)
	winter := toWinter * (1 - wrapSummer)
	sum := summer + autumn + winter
	if sum == 0 {
		sum = 1
	}
	return [3]float64{summer / sum, autumn / sum, winter / sum}
}

func windAt(t, u float64) float64 {
	return 0.62*math.Sin(TAU*3*t/LoopSec-u*3.6) + 0.34*math.Sin(TAU*5*t/LoopSec-u*5.2+0.7)
}

func leafageAt(t float64) float64 {
	s := math.Mod(math.Mod(t, LoopSec)+LoopSec, LoopSec)
	// Keep foliage full & lush through summer and peak autumn; shed gradually into winter.
	drop := 1 - smoothstep(14.5, 22.5, s)*0.92
	regrow := smoothstep(27.0, 32.0, s)
	return clamp(drop+regrow*0.92, 0.08, 1)
}

func snowfallAt(t float64) float64 {
	s := math.Mod(math.Mod(t, LoopSec)+LoopSec, LoopSec)
	rise := smoothstep(16.8, 21.8, s)
	melt := 1 - smoothstep(27.5, 32.5, s)
	return clamp(rise*melt, 0, 1)
}

func leafLitterAt(t float64) float64 {
	s := math.Mod(math.Mod(t, LoopSec)+LoopSec, LoopSec)
	pile := smoothstep(6.0, 14.5, s)
	cover := 1 - smoothstep(18.8, 24.5, s)*0.88
	return clamp(pile*cover, 0, 1)
}

func newSim() *sim {
	s := &sim{}
	s.buildLUT()
	s.buildParticles()
	s.resize(320, 200)
	return s
}

func (s *sim) buildLUT() {
	for i := 0; i < LUTSize; i++ {
		t := (float64(i) / float64(LUTSize)) * LoopSec
		w := seasonsAt(t)
		e := seasonLUTEntry{
			w:           w,
			leafage:     leafageAt(t),
			snowfall:    snowfallAt(t),
			litter:      leafLitterAt(t),
			sunStrength: blendScalar(w, [3]float64{1.0, 0.85, 0.16}),
			skyTop:      blend3(w, skyTop),
			skyHorizon:  blend3(w, skyHorizon),
			farHill:     blend3(w, farHill),
			farTree:     blend3(w, farTree),
			waterFar:    blend3(w, waterFar),
			waterNear:   blend3(w, waterNear),
			grassLit:    blend3(w, grassLit),
			grassShade:  blend3(w, grassShade),
		}
		for k := 0; k < 16; k++ {
			e.leafStops[k] = leafRamp(w, float64(k)/15.0)
		}
		s.lut[i] = e
	}
}

func (s *sim) lutAt(t float64) *seasonLUTEntry {
	p := t / LoopSec
	p -= math.Floor(p)
	idx := int(p*float64(LUTSize)) & (LUTSize - 1)
	return &s.lut[idx]
}

func (s *sim) buildParticles() {
	for i := range s.leaves {
		s.leaves[i] = leafParticle{
			u0:    0.04 + ihash(i, 1)*0.90,
			v0:    ihash(i, 2),
			speed: 1 + math.Floor(ihash(i, 3)*2),
			sway:  0.015 + ihash(i, 4)*0.03,
			drift: -0.04 - ihash(i, 7)*0.08,
			phase: ihash(i, 5) * TAU,
			hue:   ihash(i, 6),
			big:   ihash(i, 8) > 0.65,
		}
	}
	for i := range s.flakes {
		s.flakes[i] = flakeParticle{
			u0:    ihash(i, 11),
			v0:    ihash(i, 12),
			speed: 1 + math.Floor(ihash(i, 13)*2),
			amp:   0.008 + ihash(i, 14)*0.02,
			k:     1 + math.Floor(ihash(i, 15)*2),
			phase: ihash(i, 16) * TAU,
			big:   ihash(i, 17) > 0.72,
		}
	}
	s.fishes = [6]fishAgent{
		{cu: 0.30, cv: 0.55, rx: 0.11, ry: 0.036, speedK: 1, phase: 0.2, size: 1.1, col: rgb{236, 116, 52}, finCol: rgb{250, 226, 198}},
		{cu: 0.50, cv: 0.60, rx: 0.13, ry: 0.040, speedK: -1, phase: 2.1, size: 1.25, col: rgb{244, 174, 82}, finCol: rgb{254, 240, 210}},
		{cu: 0.20, cv: 0.62, rx: 0.08, ry: 0.028, speedK: 2, phase: 4.0, size: 0.9, col: rgb{196, 82, 50}, finCol: rgb{242, 166, 120}},
		{cu: 0.66, cv: 0.54, rx: 0.09, ry: 0.030, speedK: 1, phase: 1.3, size: 0.95, col: rgb{84, 114, 124}, finCol: rgb{152, 180, 188}},
		{cu: 0.42, cv: 0.52, rx: 0.14, ry: 0.025, speedK: -2, phase: 3.5, size: 0.85, col: rgb{102, 130, 134}, finCol: rgb{186, 210, 212}},
		{cu: 0.72, cv: 0.63, rx: 0.07, ry: 0.024, speedK: -1, phase: 5.1, size: 1.0, col: rgb{224, 98, 58}, finCol: rgb{246, 210, 178}},
	}
	s.butterflies = [6]butterflyAgent{
		{cu: 0.22, cv: 0.72, rx: 0.055, ry: 0.035, speedK: 1, phase: 0.4, flapHz: 14, wingCol: rgb{248, 164, 48}, edgeCol: rgb{54, 28, 16}},
		{cu: 0.36, cv: 0.66, rx: 0.065, ry: 0.042, speedK: -1, phase: 1.9, flapHz: 16, wingCol: rgb{246, 232, 136}, edgeCol: rgb{142, 112, 52}},
		{cu: 0.14, cv: 0.54, rx: 0.045, ry: 0.032, speedK: 2, phase: 3.4, flapHz: 18, wingCol: rgb{148, 214, 248}, edgeCol: rgb{42, 74, 108}},
		{cu: 0.46, cv: 0.74, rx: 0.055, ry: 0.03, speedK: -1, phase: 4.7, flapHz: 15, wingCol: rgb{250, 144, 62}, edgeCol: rgb{78, 32, 16}},
		{cu: 0.28, cv: 0.46, rx: 0.05, ry: 0.038, speedK: 1, phase: 2.8, flapHz: 17, wingCol: rgb{252, 244, 198}, edgeCol: rgb{124, 104, 68}},
		{cu: 0.62, cv: 0.72, rx: 0.045, ry: 0.028, speedK: 2, phase: 5.2, flapHz: 14, wingCol: rgb{244, 180, 68}, edgeCol: rgb{66, 36, 18}},
	}
	for i := range s.insects {
		fi := float64(i)
		s.insects[i] = insectAgent{
			cu:      0.12 + ihash(i, 71)*0.72,
			cv:      0.56 + ihash(i, 73)*0.28,
			rx:      0.014 + ihash(i, 79)*0.03,
			ry:      0.010 + ihash(i, 83)*0.022,
			speedK:  float64(1 + (i % 2)),
			phase:   ihash(i, 89)*TAU + fi*0.4,
			firefly: i%2 == 0,
		}
	}
}

func (s *sim) resize(pw, ph int) {
	if pw < 120 {
		pw = 120
	}
	if ph < 90 {
		ph = 90
	}
	if s.pw == pw && s.ph == ph {
		return
	}
	s.pw = pw
	s.ph = ph
	n := pw * ph
	s.buf = make([]float64, n*3)
	s.rgba = make([]uint8, n*4)
	s.farHills = make([]float64, pw)
	s.farHeights = make([]float64, pw)
	s.shoreY = make([]float64, pw)
	s.woodMask = make([]uint8, n)
	s.woodAlpha = make([]float64, n)
	s.woodTopEdge = make([]uint8, n)
	s.barkTex = make([]float64, n)
	s.canopyBackD = make([]float64, n)
	s.canopyBackL = make([]float64, n)
	s.canopyBackH = make([]float64, n)
	s.canopyFrontD = make([]float64, n)
	s.canopyFrontL = make([]float64, n)
	s.canopyFrontH = make([]float64, n)
	s.spreadDelay = make([]float64, n)
	s.sunGlowMap = make([]float64, n)
	s.beamMap = make([]float64, n)
	s.glareMap = make([]float64, n)
	s.sunSpotMap = make([]float64, n)
	s.canopyShMap = make([]float64, n)
	s.litterMap = make([]float64, n)
	s.swayRow = make([]int, pw)
	s.fronds = s.fronds[:0]
	s.reeds = s.reeds[:0]

	s.buildTerrain()
	s.buildWillow()
	s.buildStaticMaps()
}

func (s *sim) buildStaticMaps() {
	pw, ph := s.pw, s.ph
	fpw, fph := float64(pw), float64(ph)
	for y := 0; y < ph; y++ {
		v := float64(y) / fph
		fade := (1.0 - v*0.72) * smoothstep(0.08, 0.24, v)
		for x := 0; x < pw; x++ {
			u := float64(x) / fpw
			idx := y*pw + x

			// Pure radial distance from center (0.50, 0.50) + uneven organic lobed noise!
			// Zero linear u/v bias so it NEVER wipes left-to-right or line-by-line!
			dx := (u - 0.50) * 1.15
			dy := (v - 0.50) * 1.25
			radial := math.Hypot(dx, dy) // 0 at center -> ~0.85 at corners
			ang := math.Atan2(dy, dx)
			lobes := fbm(u*5.2+2.1, v*4.8+3.7)*0.42 + math.Sin(ang*5.0+fbm(u*3.0, v*3.0)*2.5)*0.11
			s.spreadDelay[idx] = clamp((radial*0.92+lobes-0.15)*7.6, 0.0, 7.2)

			gap1 := math.Exp(-math.Pow((u-0.12)/0.18, 2) - math.Pow((v-0.16)/0.14, 2))
			gap2 := math.Exp(-math.Pow((u-0.50)/0.15, 2) - math.Pow((v-0.18)/0.12, 2))
			s.sunGlowMap[idx] = math.Max(gap1, gap2)

			fanU := 0.32 + (u-0.32)/(1.0+(v+0.12)*0.55)
			envLeft := math.Exp(-math.Pow((fanU-0.18)/0.11, 2))
			envCenter := math.Exp(-math.Pow((fanU-0.46)/0.12, 2))
			s.beamMap[idx] = (envLeft*0.85 + envCenter*1.0) * fade

			s.glareMap[idx] = math.Exp(-math.Pow((u-0.29)/0.088, 2) - math.Pow((v-0.55)/0.056, 2))
			s.sunSpotMap[idx] = math.Exp(-math.Pow((u-0.24)/0.24, 2) - math.Pow((v-0.80)/0.18, 2))

			edgeNoise := math.Sin(v*26.0+u*16.0)*0.024 + (fbm(u*10.0, v*10.0)-0.5)*0.045
			canopyEdge := 0.30 + 0.25*math.Pow(1.0-clamp((v-0.70)/0.30, 0, 1), 1.4) + edgeNoise
			if u > canopyEdge {
				inward := clamp((u-canopyEdge)/0.07, 0, 1)
				sunPatch := math.Exp(-math.Pow((u-0.84)/0.10, 2) - math.Pow((v-0.91)/0.07, 2))
				dappleHole := clamp(0.84+0.16*math.Sin(u*38.0+v*30.0)-sunPatch*0.72, 0.1, 1.0)
				s.canopyShMap[idx] = inward * dappleHole * 0.64
			}
			s.litterMap[idx] = fbm(u*14.0+2.3, v*14.0+5.1)
		}
	}
}

func (s *sim) buildTerrain() {
	pw, ph := float64(s.pw), float64(s.ph)
	for x := 0; x < s.pw; x++ {
		u := float64(x) / pw
		hill := ph*0.055 + math.Sin(u*4.2+0.6)*(ph*0.028) + math.Sin(u*9.5+1.8)*(ph*0.014)
		s.farHills[x] = math.Max(ph*0.02, hill)

		tree := math.Sin(u*24.0)*1.6 + math.Sin(u*53.0+1.2)*1.1 + ihash(x, 3)*(ph*0.014)
		s.farHeights[x] = ph*0.036 + math.Max(0, tree)

		s.shoreY[x] = ph*0.69 + math.Sin(u*5.2+0.4)*(ph*0.014) - smoothstep(0.65, 0.98, u)*(ph*0.034)

		// Rich dense undergrowth tufts & grass blades wrapping around the stump & shrubs.
		threshold := 0.72
		if u > 0.70 {
			threshold = 0.46
		}
		if (u < 0.24 || u > 0.70) && ihash(x, 19) > threshold {
			s.reeds = append(s.reeds, reed{
				x:     x,
				h:     ph*0.024 + ihash(x, 23)*(ph*0.040),
				phase: ihash(x, 29) * TAU,
			})
		}
	}
}

func (s *sim) paintCircle(cx, cy, r float64) {
	pw, ph := s.pw, s.ph
	x0 := int(math.Max(0, math.Floor(cx-r-1)))
	x1 := int(math.Min(float64(pw-1), math.Ceil(cx+r+1)))
	y0 := int(math.Max(0, math.Floor(cy-r-1)))
	y1 := int(math.Min(float64(ph-1), math.Ceil(cy+r+1)))
	for y := y0; y <= y1; y++ {
		for x := x0; x <= x1; x++ {
			dx := float64(x) - cx
			dy := float64(y) - cy
			d := math.Hypot(dx, dy)
			a := clamp(r+0.6-d, 0, 1)
			if a <= 0 {
				continue
			}
			idx := y*pw + x
			if a > s.woodAlpha[idx] {
				s.woodAlpha[idx] = a
			}
			var lit uint8 = 1
			if dx < -r*0.24 || dy < -r*0.28 {
				lit = 3
			} else if dx < r*0.22 {
				lit = 2
			}
			if s.woodMask[idx] < lit {
				s.woodMask[idx] = lit
			}
		}
	}
}

// Clean quadratic Bezier branch (never loops or curls back!) with weeping frond anchors.
func (s *sim) bezierBranch(p0, p1, p2 [2]float64, r0, r1, wobbleAmp float64, steps int, frondDensity float64) {
	pw, ph := float64(s.pw), float64(s.ph)
	for i := 0; i <= steps; i++ {
		t := float64(i) / float64(steps)
		u := 1 - t
		wob := math.Sin(t*7.0+p2[0]*0.05) * wobbleAmp * math.Sin(t*math.Pi)
		x := u*u*p0[0] + 2*u*t*p1[0] + t*t*p2[0]
		y := u*u*p0[1] + 2*u*t*p1[1] + t*t*p2[1] + wob
		r := lerp(r0, r1, math.Pow(t, 0.8))
		s.paintCircle(x, y, r)

		ux := x / pw
		vy := y / ph
		inSwingArch := ux > 0.41 && ux < 0.66
		// Rich, denser hanging willow curtains on top-left (ux < 0.38); sparser elsewhere.
		stride := 2
		effDensity := frondDensity
		if ux < 0.38 {
			stride = 1
			effDensity = math.Min(0.95, frondDensity*2.1)
		}
		if effDensity > 0 && !inSwingArch && i%stride == 0 && ux > 0.01 && ux < 0.87 && vy > 0.02 && vy < 0.28 {
			fh := ihash(int(math.Round(x))*13+i, int(math.Round(y))*7)
			if fh < effDensity {
				vLen := ph * (0.09 + fh*0.12)
				if ux < 0.39 {
					vLen = ph * (0.18 + fh*0.23) // lush cascading weeping curtains on top-left
				}
				s.fronds = append(s.fronds, frond{
					ax:      x + (fh-0.5)*2.5,
					ay:      y,
					len:     vLen,
					phase:   fh * TAU,
					width:   1.35 + ihash(i, int(math.Round(x)))*1.15,
					sunBias: clamp(1.0-ux*0.65-vy*0.5+(fh-0.5)*0.3, 0.15, 1.0),
					back:    ihash(int(math.Round(y)), i) < 0.42,
				})
			}
		}
	}
}

func (s *sim) buildWillow() {
	pw, ph := float64(s.pw), float64(s.ph)
	scale := math.Min(pw/160.0, ph/120.0)
	if scale < 0.9 {
		scale = 0.9
	}

	// 1. Thinner, darker espresso-brown gnarled trunk flush along the right edge with subtle root flare.
	for y := 0; y < s.ph; y++ {
		v := float64(y) / ph
		if v > 0.87 {
			continue
		}
		gnarl := (fbm(0.89*6.0, v*7.5) - 0.5) * 0.011
		buttress := math.Pow(smoothstep(0.62, 0.87, v), 1.5) * 0.058
		crownFlare := smoothstep(0.22, 0.04, v) * 0.016
		leftEdgeU := 0.895 + gnarl - buttress - crownFlare

		grassLine := 0.82 + fbm(float64(y)*0.10, 4.2)*0.036
		if v > grassLine {
			continue
		}
		bottomBlend := 1.0 - smoothstep(grassLine-0.035, grassLine, v)*0.65

		leftX := leftEdgeU * pw
		for x := int(math.Floor(leftX - 2)); x < s.pw; x++ {
			fx := float64(x)
			if fx < leftX-1.0 {
				continue
			}
			a := clamp(fx-(leftX-1.0), 0, 1) * bottomBlend
			tAcross := clamp((fx-leftX)/(pw*0.11), 0, 1)
			var lit uint8 = 1
			if tAcross < 0.14 {
				lit = 3
			} else if tAcross < 0.38 {
				lit = 2
			}
			idx := y*s.pw + x
			if a > s.woodAlpha[idx] {
				s.woodAlpha[idx] = a
			}
			if s.woodMask[idx] < lit {
				s.woodMask[idx] = lit
			}
		}
	}

	// 2. Arching upper canopy limbs with fewer, subtler hanging fronds (prioritizing dense non-hanging crown leaves!).
	s.bezierBranch([2]float64{pw * 0.90, ph * 0.17}, [2]float64{pw * 0.58, ph * 0.10}, [2]float64{pw * 0.03, ph * 0.14}, 3.0*scale, 0.55*scale, 1.2*scale, 150, 0.42)
	s.bezierBranch([2]float64{pw * 0.91, ph * 0.10}, [2]float64{pw * 0.56, ph * 0.03}, [2]float64{pw * 0.14, ph * 0.05}, 2.4*scale, 0.45*scale, 1.0*scale, 120, 0.35)
	s.bezierBranch([2]float64{pw * 0.44, ph * 0.11}, [2]float64{pw * 0.24, ph * 0.12}, [2]float64{pw * 0.02, ph * 0.20}, 1.5*scale, 0.40*scale, 0.9*scale, 90, 0.48)
	s.bezierBranch([2]float64{pw * 0.28, ph * 0.14}, [2]float64{pw * 0.16, ph * 0.18}, [2]float64{pw * 0.05, ph * 0.25}, 1.1*scale, 0.32*scale, 0.7*scale, 65, 0.45)
	s.bezierBranch([2]float64{pw * 0.89, ph * 0.21}, [2]float64{pw * 0.80, ph * 0.18}, [2]float64{pw * 0.71, ph * 0.23}, 1.6*scale, 0.38*scale, 0.7*scale, 60, 0.38)

	for y := 1; y < s.ph; y++ {
		v := float64(y) / ph
		for x := 0; x < s.pw; x++ {
			i := y*s.pw + x
			if s.woodAlpha[i] > 0.45 && s.woodAlpha[(y-1)*s.pw+x] <= 0.2 {
				s.woodTopEdge[i] = 1
			}
			if s.woodAlpha[i] > 0 {
				u := float64(x) / pw
				fissure := (fbm(u*56.0, v*6.0) - 0.5) * 18
				grain := (ihash(x*2, y/2) - 0.5) * 10
				s.barkTex[i] = fissure + grain
			}
		}
	}

	// 3. Dense, rich non-hanging canopy mass filling the top branches (v=0..0.28 across top,
	// arching around the swing clearing u=0.45..0.67 at v≈0.18) with tiny airy micro-sky pinholes
	// sprinkled throughout so sky light filters through individual leaf clusters!
	maxY := int(ph * 0.44)
	for y := 0; y < maxY; y++ {
		v := float64(y) / ph
		for x := 0; x < s.pw; x++ {
			u := float64(x) / pw
			idx := y*s.pw + x

			// Richer, fuller canopy foliage wrapping across the top branch (v=0..0.22 above swing),
			// dipping generously on the left (0.33) and hugging the right crown & sub-branch (0.29).
			leftDroop := smoothstep(0.49, 0.02, u) * 0.13
			rightDroop := smoothstep(0.64, 0.90, u) * 0.11
			archBase := 0.205 + leftDroop + rightDroop

			// Extra organic leaf clusters tucked around mid-left (u=0.33..0.47) & right branch (u=0.67..0.88).
			leftGroup := math.Exp(-math.Pow((u-0.38)/0.075, 2)-math.Pow((v-0.21)/0.065, 2)) * 0.075
			rightGroup := math.Exp(-math.Pow((u-0.78)/0.095, 2)-math.Pow((v-0.22)/0.070, 2)) * 0.085
			topGroup := math.Exp(-math.Pow((u-0.55)/0.14, 2)-math.Pow((v-0.13)/0.065, 2)) * 0.045

			billow := (fbm(u*9.5, v*8.5) - 0.44) * 0.105
			leafDetail := (fbm(u*30.0+3.7, v*26.0+1.9) - 0.5) * 0.065
			dist := archBase + leftGroup + rightGroup + topGroup + billow + leafDetail - v

			if dist <= 0 {
				continue
			}

			// Airy top-left sky pockets + micro-gaps across the upper crown (matching reference!).
			hole1 := math.Exp(-math.Pow((u-0.07)/0.040, 2) - math.Pow((v-0.14)/0.036, 2))
			hole2 := math.Exp(-math.Pow((u-0.17)/0.036, 2) - math.Pow((v-0.10)/0.030, 2))
			microPin := ihash(x*7+3, y*11+5)
			pinhole := 0.0
			if v < 0.22 && microPin > 0.88 && billow < 0.02 {
				pinhole = 0.85 // tiny bright sky specks peeking between top leaves!
			}
			holeMask := clamp(1.0-(hole1+hole2)*1.08-pinhole+(leafDetail*1.8), 0, 1)
			if holeMask <= 0.14 {
				continue
			}

			rawD := clamp(dist/0.07, 0, 1) * holeMask
			clumpNoise := fbm(u*24.0+5.1, v*21.0+2.3)

			hueMacro := fbm(u*18.0+9.2, v*16.0+4.1) - 0.5
			hueMicro := ihash(x*3+7, y*5+11) - 0.5
			hueJitter := hueMacro*0.58 + hueMicro*0.42

			s.canopyBackD[idx] = clamp(rawD*1.12, 0, 1)
			s.canopyBackL[idx] = clamp(0.16+clumpNoise*0.34, 0.04, 0.55)
			s.canopyBackH[idx] = hueJitter

			frontBillow := clamp((clumpNoise-0.20)*1.80, 0, 1) * rawD
			if frontBillow > 0.05 {
				winGlow := math.Exp(-math.Pow((u-0.46)/0.18, 2) - math.Pow((v-0.17)/0.09, 2))
				leftSun := clamp(1.0-u*0.72-v*1.3, 0, 1)
				holeRim := (hole1 + hole2) * 0.65
				light := clamp(0.24+clumpNoise*0.44+leftSun*0.28+winGlow*0.38+holeRim+hueMicro*0.22, 0.06, 1.0)
				s.canopyFrontD[idx] = frontBillow
				s.canopyFrontL[idx] = light
				s.canopyFrontH[idx] = hueJitter
			}
		}
	}
}

func (s *sim) setPx(x, y int, r, g, b, a float64) {
	if x < 0 || x >= s.pw || y < 0 || y >= s.ph {
		return
	}
	i := (y*s.pw + x) * 3
	if a >= 1 {
		s.buf[i] = r
		s.buf[i+1] = g
		s.buf[i+2] = b
		return
	}
	inv := 1 - a
	s.buf[i] = s.buf[i]*inv + r*a
	s.buf[i+1] = s.buf[i+1]*inv + g*a
	s.buf[i+2] = s.buf[i+2]*inv + b*a
}

func (s *sim) addPx(x, y int, r, g, b float64) {
	if x < 0 || x >= s.pw || y < 0 || y >= s.ph {
		return
	}
	i := (y*s.pw + x) * 3
	s.buf[i] = math.Min(255, s.buf[i]+r)
	s.buf[i+1] = math.Min(255, s.buf[i+1]+g)
	s.buf[i+2] = math.Min(255, s.buf[i+2]+b)
}

func toU8(v float64) uint8 {
	if v <= 0 {
		return 0
	}
	if v >= 255 {
		return 255
	}
	return uint8(v + 0.5)
}

func (s *sim) drawCanopyLayer(dens, lightField, hueField []float64, loopT, seasonT float64, startY, limitY int) {
	pw, ph := s.pw, s.ph
	fpw, fph := float64(pw), float64(ph)
	canopyMaxY := int(math.Min(float64(limitY), fph*0.46))

	// Break up wind displacement across both x and y so integer rounding steps NEVER align
	// into a vertical moving line across the canopy!
	for x := 0; x < pw; x++ {
		s.swayRow[x] = int(math.Round(windAt(loopT, float64(x)/fpw) * 0.9))
	}

	for y := startY; y < canopyMaxY; y++ {
		ySway := int(math.Round(math.Sin(float64(y)*0.37+TAU*2*loopT/LoopSec) * 0.6))
		for x := 0; x < pw; x++ {
			srcX := int(clamp(float64(x-((s.swayRow[x]+ySway)/2)), 0, fpw-1))
			idx := y*pw + srcX

			d := dens[idx]
			if d <= 0.10 {
				continue
			}
			lt := seasonT - s.spreadDelay[y*pw+x]
			lut := s.lutAt(lt)
			localLeaf := lut.leafage
			if localLeaf <= 0.08 {
				continue
			}
			n := ihash(srcX, y)
			if n > d*localLeaf*1.48 {
				continue
			}

			l := lightField[idx]
			shimmer := 0.5 + 0.5*math.Sin(TAU*2*loopT/LoopSec+n*TAU)
			if shimmer > 0.78 && l > 0.36 {
				l = clamp(l+0.16, 0, 1)
			}
			stop := int(clamp(l, 0, 1) * 15.0)
			col := lut.leafStops[stop]

			// Rich multi-hue optical mixing (crimson/gold/olive specks + cool shadow variation)
			// sampled at srcX so leaves sway smoothly with zero vertical tearing!
			hj := hueField[idx]
			speck := ihash(srcX*13+5, y*17+9) - 0.5
			wSum, wAut := lut.w[0], lut.w[1]
			rShift := hj*(36.0*wSum+62.0*wAut+14.0) + speck*(24.0*wSum+38.0*wAut)
			gShift := hj*(-22.0*wSum-42.0*wAut+10.0) + speck*(22.0*wSum-26.0*wAut)
			bShift := hj*(18.0*wSum-10.0*wAut+16.0) + speck*(16.0*wSum+22.0*wAut)
			valVar := (n - 0.5) * 26.0

			if wAut > 0.35 && speck > 0.40 && l > 0.35 {
				rShift -= 52.0 * wAut
				gShift += 42.0 * wAut
				bShift += 12.0 * wAut
			}

			a := clamp(d*localLeaf*1.25, 0, 0.96)
			s.setPx(x, y, col[0]+rShift+valVar, col[1]+gShift+valVar*0.85, col[2]+bShift+valVar*0.5, a)
		}
	}
}

func (s *sim) drawFrondLayer(backOnly bool, loopT, seasonT float64, startY, limitY int) {
	pw, ph := s.pw, s.ph
	fpw, fph := float64(pw), float64(ph)
	frondMaxY := int(math.Min(float64(limitY), fph*0.56))

	for fi, f := range s.fronds {
		if f.back != backOnly {
			continue
		}
		u := f.ax / fpw
		localWind := windAt(loopT, u)
		ax := int(clamp(f.ax, 0, fpw-1))

		segs := int(f.len)
		for k := 1; k <= segs; k++ {
			p := float64(k) / float64(segs)
			sway := math.Sin(f.phase+localWind*1.25-p*1.6)*(0.9+p*3.2) + localWind*p*1.2
			fx := int(math.Round(f.ax + sway))
			fy := int(math.Round(f.ay + float64(k)*0.88))
			if fy < startY {
				continue
			}
			if fy >= frondMaxY {
				break
			}
			cx := int(clamp(float64(fx), 0, fpw-1))
			lut := s.lutAt(seasonT - s.spreadDelay[fy*pw+cx])
			localLeaf := lut.leafage

			leafSeed := ihash(fi*37+k, ax)
			hasLeaf := leafSeed < localLeaf*0.92
			if hasLeaf {
				sprayW := f.width * (1.0 - p*0.65)
				l := clamp(f.sunBias*(0.52+p*0.42)+(leafSeed-0.5)*0.34, 0.06, 1.0)
				if f.back {
					l *= 0.62
				}
				col := lut.leafStops[int(clamp(l, 0, 1)*15.0)]
				hj := ihash(fi*19+k, fy) - 0.5
				rShift := hj * (22.0*lut.w[0] + 44.0*lut.w[1])
				gShift := hj * (-16.0*lut.w[0] - 32.0*lut.w[1])
				s.setPx(fx, fy, col[0]+rShift, col[1]+gShift, col[2], 0.90)
				if sprayW > 0.95 && k%2 == 0 {
					off := 1
					if (k+fi)%3 == 0 {
						off = -1
					}
					colSide := lut.leafStops[int(clamp(l-0.18, 0.04, 1.0)*15.0)]
					s.setPx(fx+off, fy, colSide[0]-rShift*0.5, colSide[1]-gShift*0.5, colSide[2], 0.78)
				}
			} else if k%2 == 0 || p < 0.42 {
				s.setPx(fx, fy, 52, 42, 36, 0.65)
			}
		}
	}
}

func (s *sim) drawWillowAndSwing(
	loopT, seasonT float64,
	anchorX, anchorY, seatCenterX float64,
	seatY int,
	seatHalfW float64,
	startY, maxY int,
) {
	pw, ph := s.pw, s.ph
	fph := float64(ph)
	limitY := ph
	if maxY > 0 && maxY < ph {
		limitY = maxY
	}
	if startY < 0 {
		startY = 0
	}

	s.drawCanopyLayer(s.canopyBackD, s.canopyBackL, s.canopyBackH, loopT, seasonT, startY, limitY)
	s.drawFrondLayer(true, loopT, seasonT, startY, limitY)

	for y := startY; y < limitY; y++ {
		for x := 0; x < pw; x++ {
			idx := y*pw + x
			a := s.woodAlpha[idx]
			if a <= 0 {
				continue
			}
			bt := s.barkTex[idx]
			var base rgb
			switch s.woodMask[idx] {
			case 3:
				base = barkLit
			case 2:
				base = barkMid
			default:
				base = barkDark
			}
			r := base[0] + bt
			g := base[1] + bt*0.80
			b := base[2] + bt*0.68
			if s.woodTopEdge[idx] != 0 {
				localSnow := snowfallAt(seasonT - s.spreadDelay[idx])
				if localSnow > 0.12 {
					r = lerp(r, snowLit[0], localSnow*0.92)
					g = lerp(g, snowLit[1], localSnow*0.92)
					b = lerp(b, snowLit[2], localSnow*0.92)
				}
			}
			s.setPx(x, y, r, g, b, a)
		}
	}

	ropeSpan := seatHalfW * 0.78
	ropeLag := -0.014 * math.Cos(TAU*6*loopT/LoopSec) * fph * 0.12
	ropeOffsets := [2]float64{-ropeSpan, ropeSpan}
	steps := int(math.Max(1, float64(seatY)-anchorY))
	for _, dxOff := range ropeOffsets {
		x0 := anchorX + dxOff*0.88
		x1 := seatCenterX + dxOff
		for k := 0; k <= steps; k++ {
			p := float64(k) / float64(steps)
			bow := math.Sin(p*math.Pi) * ropeLag
			rx := int(math.Round(lerp(x0, x1, p) + bow))
			ry := int(math.Round(lerp(anchorY, float64(seatY), p)))
			if ry >= startY && ry < limitY {
				sunTint := clamp(1.0-p*0.45, 0.55, 1.0)
				s.setPx(rx, ry, 206*sunTint, 182*sunTint, 140*sunTint, 0.94)
			}
		}
	}
	if seatY >= startY && seatY < limitY {
		seatSnow := snowfallAt(seasonT - 2.0)
		sx0 := int(math.Round(seatCenterX - seatHalfW))
		sx1 := int(math.Round(seatCenterX + seatHalfW))
		for x := sx0; x <= sx1; x++ {
			s.setPx(x, seatY, seatLit[0], seatLit[1], seatLit[2], 1)
			if seatY+1 < limitY {
				s.setPx(x, seatY+1, seatDark[0], seatDark[1], seatDark[2], 1)
			}
			if seatSnow > 0.25 && seatY-1 >= startY {
				s.setPx(x, seatY-1, snowLit[0], snowLit[1], snowLit[2], seatSnow*0.92)
			}
		}
	}

	s.drawCanopyLayer(s.canopyFrontD, s.canopyFrontL, s.canopyFrontH, loopT, seasonT, startY, limitY)
	s.drawFrondLayer(false, loopT, seasonT, startY, limitY)
}

func (s *sim) step(t, seasonOverride float64) {
	pw, ph := s.pw, s.ph
	fpw, fph := float64(pw), float64(ph)
	loopT := math.Mod(math.Mod(t, LoopSec)+LoopSec, LoopSec)
	seasonT := loopT
	if seasonOverride >= 0 {
		seasonT = math.Mod(math.Mod(seasonOverride, LoopSec)+LoopSec, LoopSec)
	}
	wGlobal := seasonsAt(seasonT - 1.8)
	snowGlobal := snowfallAt(seasonT - 1.8)

	cLit := blend3(wGlobal, cloudLit)
	cShade := blend3(wGlobal, cloudShade)

	horizonY := int(math.Round(fph * 0.42))
	lakeBottomY := int(math.Round(fph * 0.71))
	sunStrengthGlobal := blendScalar(wGlobal, [3]float64{1.0, 0.72, 0.16})

	// Calm gentle swing (~6s period, anchored cleanly onto the main arching limb).
	swingAngle := 0.105 * math.Sin(TAU*6*loopT/LoopSec)
	anchorX := fpw * 0.595
	anchorY := fph * 0.130
	ropeLen := fph * 0.495
	seatCenterX := anchorX + math.Sin(swingAngle)*ropeLen
	seatY := int(math.Round(anchorY + math.Cos(swingAngle)*ropeLen))
	seatHalfW := math.Max(6.0, fpw*0.044)

	// 1. Sky, sunlit canopy gap, clouds, distant hills & treeline.
	for y := 0; y < horizonY; y++ {
		gy := float64(y) / float64(horizonY)
		gyPow := math.Pow(gy, 0.85)
		v := float64(y) / fph
		for x := 0; x < pw; x++ {
			idx := y*pw + x
			lut := s.lutAt(seasonT - s.spreadDelay[idx])
			lw := lut.w
			localSnow := lut.snowfall

			sTop := lut.skyTop
			sHorizon := lut.skyHorizon
			base := mixRGB(sTop, sHorizon, gyPow)

			sunGlow := s.sunGlowMap[idx] * (0.36*lw[0] + 0.36*lw[1] + 0.10*lw[2])
			r := clamp(base[0]+sunGlow*56, 0, 255)
			g := clamp(base[1]+sunGlow*50, 0, 255)
			b := clamp(base[2]+sunGlow*34, 0, 255)

			u := float64(x) / fpw
			if v < 0.35 {
				cu := math.Mod(u-loopT/LoopSec+1.0, 1.0)
				d1a := ((cu-0.25)/0.14)*((cu-0.25)/0.14) + ((v-0.14)/0.055)*((v-0.14)/0.055)
				d1b := ((cu-0.32)/0.10)*((cu-0.32)/0.10) + ((v-0.12)/0.045)*((v-0.12)/0.045)
				d2 := ((cu-0.66)/0.15)*((cu-0.66)/0.15) + ((v-0.18)/0.05)*((v-0.18)/0.05)
				c1a := math.Max(0, 1-d1a)
				c1b := math.Max(0, 1-d1b)
				c2 := math.Max(0, 1-d2)
				cloud := clamp((c1a*c1a+0.8*c1b*c1b+c2*c2-0.28)*1.5, 0, 1) * (0.65 - lw[2]*0.2)
				if cloud > 0.02 {
					cc := mixRGB(cLit, cShade, clamp((v-0.08)/0.14, 0, 1))
					r = lerp(r, cc[0], cloud)
					g = lerp(g, cc[1], cloud)
					b = lerp(b, cc[2], cloud)
				}
			}

			hillTop := float64(horizonY) - s.farHills[x]
			if float64(y) >= hillTop {
				depth := (float64(y) - hillTop) / math.Max(1, s.farHills[x])
				hCol := mixRGB(lut.farHill, sHorizon, 0.35*(1-depth))
				r = lerp(r, hCol[0], 0.68)
				g = lerp(g, hCol[1], 0.68)
				b = lerp(b, hCol[2], 0.68)
			}

			treeTop := float64(horizonY) - s.farHeights[x]
			if float64(y) >= treeTop {
				depth := (float64(y) - treeTop) / math.Max(1, s.farHeights[x])
				tex := ihash(x, y) * 0.14
				col := mixRGB(lut.farTree, snowShade, localSnow*0.48*(1-depth))
				r = lerp(col[0], col[0]*0.66, depth) + tex*14
				g = lerp(col[1], col[1]*0.66, depth) + tex*14
				b = lerp(col[2], col[2]*0.66, depth) + tex*14
			}
			s.setPx(x, y, r, g, b, 1)
		}
	}

	// Distant birds.
	birdVis := clamp(1.0-wGlobal[2]*1.2, 0, 1)
	if birdVis > 0.1 {
		for bi := 0; bi < 4; bi++ {
			fb := float64(bi)
			bu := math.Mod(0.32+fb*0.038+loopT/LoopSec*0.26, 0.7)
			bv := 0.22 + fb*0.018 + math.Sin(TAU*2*loopT/LoopSec+fb)*0.01
			bx := int(math.Round(bu * fpw))
			by := int(math.Round(bv * fph))
			if by < horizonY-6 {
				flap := int(math.Round(math.Sin(TAU*10*loopT/LoopSec + fb*1.5)))
				s.setPx(bx, by, 40, 48, 52, 0.72*birdVis)
				s.setPx(bx-1, by-flap, 40, 48, 52, 0.55*birdVis)
				s.setPx(bx+1, by-flap, 40, 48, 52, 0.55*birdVis)
			}
		}
	}

	// 2. Render upper tree, foliage & moving swing into upper buffer so lake reflects ALL of it!
	s.drawWillowAndSwing(loopT, seasonT, anchorX, anchorY, seatCenterX, seatY, seatHalfW, 0, horizonY)

	// 3. Calm, liquid water reflections + gentle wave-crest light ribbons + soft sparkles.
	phase2 := TAU * 2 * loopT / LoopSec
	phase3 := TAU * 3 * loopT / LoopSec
	phase4 := TAU * 4 * loopT / LoopSec
	rayWind := windAt(loopT, 0.35)

	for y := horizonY; y < lakeBottomY; y++ {
		wy := float64(y-horizonY) / math.Max(1, float64(lakeBottomY-horizonY))
		v := float64(y) / fph
		fy := float64(y)
		wobX := (math.Sin(fy*0.52+phase2) + 0.45*math.Sin(fy*1.12-phase3) + 0.25*math.Cos(fy*1.8+phase4)) * (fpw * 0.011)
		wobY := (math.Sin(fy*0.84+phase2) + 0.35*math.Cos(fy*1.6-phase3)) * 0.95
		waveSliceY := math.Sin(fy*1.4 - phase3)

		for x := 0; x < pw; x++ {
			if fy >= s.shoreY[x] {
				continue
			}
			idx := y*pw + x
			lut := s.lutAt(seasonT - s.spreadDelay[idx])
			waterBase := mixRGB(lut.waterFar, lut.waterNear, wy)
			sunStrength := lut.sunStrength

			fx := float64(x)
			localWobX := wobX + math.Sin(fx*0.14-phase2+fy*0.35)*(fpw*0.003)
			rx := int(clamp(math.Round(fx+localWobX), 0, fpw-1))
			ry := int(clamp(math.Round(float64(horizonY-1)-(float64(y-horizonY)*0.84+wobY)), 0, float64(horizonY-1)))
			reflIdx := (ry*pw + rx) * 3
			reflMix := 0.58 * (1 - wy*0.44)
			r := lerp(waterBase[0], s.buf[reflIdx], reflMix)
			g := lerp(waterBase[1], s.buf[reflIdx+1], reflMix)
			b := lerp(waterBase[2], s.buf[reflIdx+2], reflMix)

			u := fx / fpw
			fanU := 0.32 + (u-0.32)/(1.0+(v+0.12)*0.55)
			rayHit := 0.5 + 0.5*math.Sin(fanU*76.0+rayWind*0.75)

			glare := s.glareMap[idx] * sunStrength
			if glare > 0.02 {
				ribbon1 := math.Sin(fx*0.24 - phase3 + waveSliceY*2.2)
				ribbon2 := math.Cos(fx*0.15 + phase2 - fy*0.85)
				crest := clamp((ribbon1*0.6+ribbon2*0.4+0.4)*1.15, 0, 1)
				ga := clamp(glare*(0.38+0.68*crest)*(0.7+0.4*rayHit), 0, 0.94)
				r = lerp(r, 250, ga)
				g = lerp(g, 252, ga)
				b = lerp(b, 236, ga)
			}

			beamWater := s.beamMap[idx] * (0.35 + 0.65*rayHit) * sunStrength
			if beamWater > 0.05 {
				caustic := math.Sin(fx*0.18 + fy*1.65 - phase4)
				if caustic > 0.45 {
					sa := (caustic - 0.45) * 1.8 * beamWater * 0.65
					r = clamp(r+210*sa, 0, 255)
					g = clamp(g+228*sa, 0, 255)
					b = clamp(b+212*sa, 0, 255)
				}
			}

			rip := math.Sin(fx*0.22 + fy*1.55 - phase3)
			if rip > 0.76 {
				boost := (rip - 0.76) * 2.1
				r = clamp(r+boost*32, 0, 255)
				g = clamp(g+boost*40, 0, 255)
				b = clamp(b+boost*44, 0, 255)
			}

			pathCenter := 0.31 + wy*0.13
			pathHalf := 0.14 + wy*0.27
			if math.Abs(u-pathCenter) < pathHalf && y > horizonY+1 {
				cell := ihash(x>>1, y)
				tw := math.Sin(phase3 + cell*TAU*4)
				threshold := 1 - sunStrength*0.30
				if cell > threshold && tw > 0.34 {
					glint := clamp((tw-0.34)*1.8, 0, 1) * sunStrength
					r = lerp(r, 254, glint)
					g = lerp(g, 250, glint)
					b = lerp(b, 226, glint)
				}
			}
			s.setPx(x, y, r, g, b, 1)
		}
	}

	// 3b. Swimming fishes beneath water + 2 periodic jumping fish arcs + splash rings!
	waterShade := mixRGB(blend3(wGlobal, waterNear), rgb{16, 44, 58}, 0.45)
	fishVis := 1.0 - snowGlobal*0.45
	for i, fa := range s.fishes {
		theta := TAU*fa.speedK*(loopT/LoopSec) + fa.phase
		u := fa.cu + fa.rx*math.Cos(theta)
		v := fa.cv + fa.ry*math.Sin(theta)
		du := -fa.rx * fa.speedK * math.Sin(theta)
		dv := fa.ry * fa.speedK * math.Cos(theta)
		lenV := math.Hypot(du, dv) + 1e-6
		dirX, dirY := du/lenV, dv/lenV

		fx := u * fpw
		fy := v * fph
		if int(fx) < 2 || int(fx) >= pw-2 || fy <= float64(horizonY+2) || fy >= s.shoreY[int(fx)]-2 {
			continue
		}

		depth := clamp((fy-float64(horizonY))/(fph*0.24), 0, 1)
		bodyCol := mixRGB(fa.col, waterShade, 0.32+depth*0.24)
		finCol := mixRGB(fa.finCol, waterShade, 0.28+depth*0.24)
		alpha := (0.86 - depth*0.18) * fishVis

		wag := math.Sin(TAU*10*(loopT/LoopSec)+float64(i)*1.7) * 0.9
		perpX, perpY := -dirY, dirX

		s.setPx(int(math.Round(fx+dirX*1.6)), int(math.Round(fy+dirY*1.1)), finCol[0], finCol[1], finCol[2], alpha*0.9)
		s.setPx(int(math.Round(fx)), int(math.Round(fy)), bodyCol[0], bodyCol[1], bodyCol[2], alpha)
		s.setPx(int(math.Round(fx-dirX*0.8)), int(math.Round(fy-dirY*0.6)), bodyCol[0], bodyCol[1], bodyCol[2], alpha*0.9)
		if fa.size > 1.0 {
			s.setPx(int(math.Round(fx+perpX*0.8)), int(math.Round(fy+perpY*0.8)), bodyCol[0], bodyCol[1], bodyCol[2], alpha*0.75)
		}
		tx := fx - dirX*2.0 + perpX*wag
		ty := fy - dirY*1.3 + perpY*wag*0.6
		s.setPx(int(math.Round(tx)), int(math.Round(ty)), finCol[0], finCol[1], finCol[2], alpha*0.82)
	}

	// Calm periodic fish leaps (~every 12s each, seamless across 36s loop).
	if snowGlobal < 0.45 {
		for ji := 0; ji < 2; ji++ {
			cycle := fract(loopT/12.0 + float64(ji)*0.52)
			startU := 0.26 + float64(ji)*0.22
			baseV := 0.56 + float64(ji)*0.04
			jumpSpanU := 0.075
			if ji == 1 {
				jumpSpanU = -0.065
			}
			waterY := baseV * fph

			// Airborne parabolic leap during cycle [0.05 .. 0.28].
			if cycle >= 0.05 && cycle <= 0.28 {
				jp := (cycle - 0.05) / 0.23
				ju := startU + jumpSpanU*jp
				arcH := fph * 0.085 * 4.0 * jp * (1.0 - jp)
				jx := ju * fpw
				jy := waterY - arcH

				// Tangent along parabolic trajectory.
				vx := jumpSpanU * fpw
				vy := -fph * 0.085 * 4.0 * (1.0 - 2.0*jp)
				vlen := math.Hypot(vx, vy) + 1e-6
				dx, dy := vx/vlen, vy/vlen

				col := rgb{248, 148, 68}
				belly := rgb{255, 242, 218}
				if ji == 1 {
					col = rgb{186, 214, 224}
				}
				fa := 1.0 - snowGlobal*1.5
				s.setPx(int(math.Round(jx+dx*1.8)), int(math.Round(jy+dy*1.8)), belly[0], belly[1], belly[2], fa)
				s.setPx(int(math.Round(jx)), int(math.Round(jy)), col[0], col[1], col[2], fa)
				s.setPx(int(math.Round(jx-dx*1.6)), int(math.Round(jy-dy*1.6)), col[0]*0.85, col[1]*0.85, col[2]*0.85, fa*0.92)
				s.setPx(int(math.Round(jx-dx*2.8)), int(math.Round(jy-dy*2.8)), belly[0], belly[1], belly[2], fa*0.85)
			}

			// Water splash droplets + concentric ripple rings at takeoff (0.05) and splashdown (0.28)!
			for _, trigger := range [2]float64{0.05, 0.28} {
				dt := cycle - trigger
				if dt >= 0 && dt < 0.34 {
					sp := dt / 0.34
					sx := (startU + jumpSpanU*clamp((trigger-0.05)/0.23, 0, 1)) * fpw
					// Expanding white splash ring.
					radX := (2.0 + sp*12.0) * (fpw / 240.0)
					radY := radX * 0.36
					ra := (1.0 - sp) * 0.72 * (1 - snowGlobal)
					for a := 0; a < 24; a++ {
						ang := float64(a) / 24.0 * TAU
						rx := int(math.Round(sx + math.Cos(ang)*radX))
						ry := int(math.Round(waterY + math.Sin(ang)*radY))
						if ry > horizonY && rx >= 0 && rx < pw && float64(ry) < s.shoreY[rx] {
							s.addPx(rx, ry, 210*ra, 232*ra, 240*ra)
						}
					}
					// Flying white splash droplets right after splashdown/exit.
					if sp < 0.45 {
						dp := sp / 0.45
						for d := 0; d < 5; d++ {
							fd := float64(d) - 2.0
							dx := sx + fd*dp*3.5
							dy := waterY - (1.0-dp)*dp*fph*0.045*(1.0+math.Abs(fd)*0.25)
							s.setPx(int(math.Round(dx)), int(math.Round(dy)), 244, 250, 255, (1.0-dp)*0.85)
						}
					}
				}
			}
		}
	}

	// Floating autumn leaves on the pond surface.
	if wGlobal[1] > 0.12 {
		for li := 0; li < 12; li++ {
			fl := float64(li)
			lu := math.Mod(0.14+fl*0.068+loopT/LoopSec*0.08, 0.80)
			lv := 0.48 + ihash(li, 41)*0.15 + math.Sin(TAU*3*loopT/LoopSec+fl)*0.008
			lx := int(math.Round(lu * fpw))
			ly := int(math.Round(lv * fph))
			if lx >= 1 && lx < pw-1 && ly > horizonY && float64(ly) < s.shoreY[lx]-1 {
				col := leafAutumn[li%3]
				s.setPx(lx, ly, col[0], col[1], col[2], wGlobal[1]*0.86)
				s.addPx(lx-1, ly, 42*wGlobal[1], 58*wGlobal[1], 62*wGlobal[1])
			}
		}
	}

	// 4. Meadow bank + dynamic breeze-shifting seasonal canopy shadows + moving swing shadow.
	swingOffset := seatCenterX - anchorX
	shWave1 := int(math.Round(windAt(loopT, 0.65) * 3.8))
	shWave2 := int(math.Round(windAt(loopT, 0.42) * 2.6))

	for x := 0; x < pw; x++ {
		sy := int(math.Floor(s.shoreY[x]))
		fx := float64(x)
		u := fx / fpw
		shX1 := int(clamp(float64(x-shWave1), 0, fpw-1))
		shX2 := int(clamp(float64(x+shWave2), 0, fpw-1))
		for y := sy; y < ph; y++ {
			idx := y*pw + x
			fy := float64(y)
			v := fy / fph
			depth := (fy - float64(sy)) / math.Max(1, fph-float64(sy))

			// Ground lags and transitions more slowly than the sky/canopy for natural inertia.
			ltG := seasonT - s.spreadDelay[idx]*1.35 - 1.4
			lutA := s.lutAt(ltG)
			lutB := s.lutAt(ltG - 2.6)
			lw := lutA.w
			localLeaf := lutA.leafage
			localSnow := (lutA.snowfall + lutB.snowfall) * 0.5
			localLitter := (lutA.litter + lutB.litter) * 0.5
			localSun := (lutA.sunStrength + lutB.sunStrength) * 0.5

			gLit := mixRGB(lutA.grassLit, lutB.grassLit, 0.5)
			gShade := mixRGB(lutA.grassShade, lutB.grassShade, 0.5)
			tex := ihash(x, y)
			blade := ihash(x*2, y/2)

			sunSpot := s.sunSpotMap[idx] * localSun
			shadeFactor := clamp(0.28+blade*0.30-sunSpot*0.42, 0.04, 0.82)
			base := mixRGB(gLit, gShade, shadeFactor)

			// Multi-hue grass mixing: warm golden-lime blades, cool emerald blades & subtle petal flecks.
			bladeMix := (ihash(x*5+3, y*7+1) - 0.5)
			r := base[0] + (tex-0.5)*18 + bladeMix*(18.0*lw[0]+28.0*lw[1])
			g := base[1] + (tex-0.5)*20 + bladeMix*(-12.0*lw[0]+14.0*lw[1])
			b := base[2] + (tex-0.5)*12 - bladeMix*10.0

			if y-sy <= 1 {
				r *= 0.72
				g *= 0.78
				b *= 0.82
			}

			if localLitter > 0.05 && u > 0.12 {
				if s.litterMap[idx] > 0.54 && tex > 1-localLitter*0.58 {
					leafCol := leafAutumn[int(ihash(x+7, y+3)*3)%3]
					la := localLitter * 0.72
					r = lerp(r, leafCol[0], la)
					g = lerp(g, leafCol[1], la)
					b = lerp(b, leafCol[2], la)
				}
			}

			if localSnow > 0.04 {
				snowCol := mixRGB(snowLit, snowShade, shadeFactor*0.65+(1-depth)*0.18)
				cov := math.Min(1, localSnow*(0.88+tex*0.22))
				r = lerp(r, snowCol[0], cov)
				g = lerp(g, snowCol[1], cov)
				b = lerp(b, snowCol[2], cov)
			}

			// Two overlapping wind-shifted canopy shadow layers -> dappled shadows visibly breathe & dance!
			sh1 := s.canopyShMap[y*pw+shX1]
			sh2 := s.canopyShMap[y*pw+shX2]
			// In winter when leaves fall, bare branch-lattice shadows flicker across the snow!
			bareLattice := 0.35 + 0.65*math.Abs(math.Sin(u*28.0+v*24.0+float64(shWave1)*0.25))
			foliageMask := lerp(bareLattice*0.48, 1.0, localLeaf)
			shadowStr := (sh1*0.65 + sh2*0.35) * foliageMask

			// Trunk & root cast shadow shifting slightly with seasonal sun elevation.
			trunkEdge := 0.76 - lw[2]*0.06
			if u > trunkEdge {
				td := clamp((u-trunkEdge)/0.14, 0, 1)
				shadowStr = math.Max(shadowStr, td*0.68)
			}

			// Moving swing seat shadow gliding distinctly across the meadow!
			shSeatX := seatCenterX + (fy-float64(seatY))*0.24 + swingOffset*0.18
			shSeatY := fph * (0.765 + lw[2]*0.02)
			shDist := math.Hypot((fx-shSeatX)/(seatHalfW*1.45), (fy-shSeatY)/(fph*0.026))
			if shDist < 1 {
				shadowStr = math.Max(shadowStr, (1-shDist)*0.66)
			}

			if shadowStr > 0 {
				sa := clamp(shadowStr*(0.42+localSun*0.58), 0, 0.80)
				// Seasonal shadow color shift: cool green (summer), warm olive-umber (autumn), crisp indigo-slate (winter).
				rMul := 1.0 - sa*(1.05*lw[0]+0.96*lw[1]+1.12*lw[2])
				gMul := 1.0 - sa*(0.90*lw[0]+0.92*lw[1]+0.98*lw[2])
				bMul := 1.0 - sa*(0.82*lw[0]+1.02*lw[1]+0.74*lw[2])
				r *= clamp(rMul, 0.15, 1.0)
				g *= clamp(gMul, 0.18, 1.0)
				b *= clamp(bMul, 0.22, 1.0)
			}
			s.setPx(x, y, r, g, b, 1)
		}
	}

	// 5. Draw lower willow trunk/roots, hanging fronds & moving swing cleanly in front of lake & bank!
	s.drawWillowAndSwing(loopT, seasonT, anchorX, anchorY, seatCenterX, seatY, seatHalfW, horizonY, ph)

	// 5b. Lush seasonal shrubs hugging the tree stump & roots + dense foreground grass tufts!
	shrubMounds := [6][4]float64{
		{0.77, 0.835, 0.036, 0.032},
		{0.82, 0.822, 0.044, 0.038},
		{0.875, 0.832, 0.048, 0.040},
		{0.935, 0.828, 0.045, 0.038},
		{0.98, 0.838, 0.038, 0.034},
		{0.73, 0.848, 0.028, 0.025},
	}
	shMinX := int(math.Floor(fpw * 0.69))
	shMinY := int(math.Floor(fph * 0.77))
	shMaxY := int(math.Min(float64(ph), math.Ceil(fph*0.90)))
	breezeStump := windAt(loopT, 0.85)
	for y := shMinY; y < shMaxY; y++ {
		v := float64(y) / fph
		for x := shMinX; x < pw; x++ {
			u := float64(x) / fpw
			bestD := 0.0
			bestL := 0.0
			n := ihash(x, y)
			for _, sm := range shrubMounds {
				du := (u - sm[0]) / sm[2]
				dv := (v - sm[1]) / sm[3]
				r2 := du*du + dv*dv
				if r2 > 1.3 {
					continue
				}
				effR2 := r2 - (n-0.48)*0.45
				if effR2 < 1.0 {
					d := clamp((1.0-effR2)*1.5, 0, 1)
					l := clamp(0.45-du*0.28-dv*0.48+(n-0.5)*0.28, 0.05, 0.95)
					if d > bestD {
						bestD = d
						bestL = l
					}
				}
			}
			if bestD > 0.12 {
				idx := y*pw + x
				lut := s.lutAt(seasonT - s.spreadDelay[idx]*1.25 - 1.0)
				col := lut.leafStops[int(clamp(bestL, 0, 1)*15.0)]
				if lut.snowfall > 0.18 && bestL > 0.62 {
					col = mixRGB(col, snowLit, lut.snowfall*0.85)
				}
				sx := int(clamp(float64(x)+math.Round(breezeStump*0.45), 0, fpw-1))
				s.setPx(sx, y, col[0], col[1], col[2], clamp(bestD*1.15, 0, 0.96))
			}
		}
	}

	gLitGlobal := blend3(wGlobal, grassLit)
	gShadeGlobal := blend3(wGlobal, grassShade)
	for _, rd := range s.reeds {
		sy := s.shoreY[rd.x]
		if float64(rd.x) > fpw*0.70 {
			sy = fph * (0.815 + ihash(rd.x, 53)*0.065)
		}
		u := float64(rd.x) / fpw
		breeze := windAt(loopT, u)
		segs := int(rd.h)
		lean := (ihash(rd.x, 31) - 0.5) * 1.4
		for k := 0; k < segs; k++ {
			p := float64(k) / math.Max(1, float64(segs))
			rx := int(math.Round(float64(rd.x) + (lean+math.Sin(rd.phase+breeze))*p*1.7))
			ry := int(math.Round(sy - float64(k)*0.85))
			col := mixRGB(gShadeGlobal, gLitGlobal, p*0.68)
			if snowGlobal > 0.3 {
				col = mixRGB(col, snowLit, snowGlobal*0.5)
			}
			s.setPx(rx, ry, col[0], col[1], col[2], 0.90)
		}
	}

	// 6. Fluttering butterflies & hovering insects / fireflies (summer & autumn!).
	insectVis := clamp(1.0-snowGlobal*2.2, 0, 1)
	if insectVis > 0.05 {
		// Butterflies fluttering gracefully with animated wings.
		for bi, bf := range s.butterflies {
			p := loopT / LoopSec
			ang := TAU*bf.speedK*p + bf.phase
			bu := bf.cu + bf.rx*math.Sin(ang) + 0.018*math.Cos(ang*2.0)
			bv := bf.cv + bf.ry*math.Sin(ang*2.0+bf.phase)
			bx := int(math.Round(bu * fpw))
			by := int(math.Round(bv * fph))
			if bx < 2 || bx >= pw-2 || by < 2 || by >= ph-2 {
				continue
			}
			flap := math.Abs(math.Sin(TAU*bf.flapHz*p + float64(bi)))
			s.setPx(bx, by, bf.edgeCol[0], bf.edgeCol[1], bf.edgeCol[2], insectVis*0.92)
			if flap > 0.35 {
				s.setPx(bx-1, by-1, bf.wingCol[0], bf.wingCol[1], bf.wingCol[2], insectVis*0.92)
				s.setPx(bx+1, by-1, bf.wingCol[0], bf.wingCol[1], bf.wingCol[2], insectVis*0.92)
			}
			if flap > 0.7 {
				s.setPx(bx-1, by, bf.wingCol[0]*0.85, bf.wingCol[1]*0.85, bf.wingCol[2]*0.85, insectVis*0.78)
				s.setPx(bx+1, by, bf.wingCol[0]*0.85, bf.wingCol[1]*0.85, bf.wingCol[2]*0.85, insectVis*0.78)
			}
		}

		// Skimming pond insects & sunlit golden firefly/gnat glints.
		for ii, ins := range s.insects {
			p := loopT / LoopSec
			iu := ins.cu + ins.rx*math.Sin(TAU*ins.speedK*p+ins.phase)
			iv := ins.cv + ins.ry*math.Cos(TAU*(ins.speedK+1)*p+ins.phase)
			ix := int(math.Round(iu * fpw))
			iy := int(math.Round(iv * fph))
			if ix < 1 || ix >= pw-1 || iy < 1 || iy >= ph-1 {
				continue
			}
			pulse := 0.45 + 0.55*math.Sin(TAU*3*p+float64(ii)*1.7)
			if ins.firefly {
				s.addPx(ix, iy, 130*pulse*insectVis, 120*pulse*insectVis, 55*pulse*insectVis)
			} else {
				s.setPx(ix, iy, 235, 240, 210, 0.7*pulse*insectVis)
			}
		}
	}

	// 7. Fluttering falling leaves.
	leafIntensity := math.Min(1, wGlobal[0]*0.07+wGlobal[1]*1.25+smoothstep(13.0, 17.0, seasonT)*0.35)
	if leafIntensity > 0.04 {
		count := int(math.Round(leafIntensity * float64(len(s.leaves))))
		for i := 0; i < count; i++ {
			lf := s.leaves[i]
			p := loopT / LoopSec
			v := math.Mod(lf.v0+lf.speed*p+0.015*math.Cos(TAU*3*p+lf.phase), 1.0)
			u := lf.u0 + math.Sin(TAU*2*p+lf.phase)*lf.sway + lf.drift*p
			px := ((int(math.Round(u*fpw)) % pw) + pw) % pw
			py := int(math.Round(v*(fph-6))) + 3
			col := leafAutumn[int(lf.hue*3)%3]
			if wGlobal[0] > 0.6 {
				col = leafSummer[int(lf.hue*2)%2+2]
			}
			a := clamp(leafIntensity*1.15, 0, 1)
			s.setPx(px, py, col[0], col[1], col[2], a)
			if lf.big {
				s.setPx(px+1, py, col[0]*0.85, col[1]*0.85, col[2]*0.85, a*0.75)
			}
		}
	}

	// 8. Winter snowfall.
	if snowGlobal > 0.05 {
		activeFlakes := int(math.Round(snowGlobal * float64(len(s.flakes))))
		for i := 0; i < activeFlakes; i++ {
			fl := s.flakes[i]
			u := fl.u0 + fl.amp*math.Sin(TAU*fl.k*loopT/LoopSec+fl.phase)
			v := math.Mod(fl.v0+fl.speed*(loopT/LoopSec), 1.08) - 0.04
			px := int(math.Round(u * fpw))
			py := int(math.Round(v * fph))
			scale := 0.65
			if fl.big {
				scale = 0.92
			}
			alpha := clamp(snowGlobal*1.15, 0, 1) * scale
			s.setPx(px, py, snowLit[0], snowLit[1], snowLit[2], alpha)
			if fl.big {
				s.setPx(px+1, py, snowLit[0], snowLit[1], snowLit[2], alpha*0.85)
				s.setPx(px, py+1, snowLit[0], snowLit[1], snowLit[2], alpha*0.85)
				s.setPx(px+1, py+1, snowLit[0], snowLit[1], snowLit[2], alpha*0.65)
			}
		}
	}

	// 9. Gentle volumetric diagonal god-rays + slow drifting pollen motes.
	bCol := blend3(wGlobal, beamCol)
	beamStrength := blendScalar(wGlobal, [3]float64{0.25, 0.24, 0.05})
	if beamStrength > 0.01 {
		pulse := 0.88 + 0.12*math.Sin(TAU*2*loopT/LoopSec)
		for y := 0; y < ph-3; y++ {
			v := float64(y) / fph
			for x := 0; x < pw; x++ {
				env := s.beamMap[y*pw+x]
				if env <= 0.02 {
					continue
				}
				u := float64(x) / fpw
				fanU := 0.32 + (u-0.32)/(1.0+(v+0.12)*0.55)
				s1 := 0.5 + 0.5*math.Sin(fanU*76.0+rayWind*0.75)
				s2 := 0.5 + 0.5*math.Sin(fanU*132.0-rayWind*0.55+1.1)
				shaft := s1*s1*0.68 + s2*s2*0.32
				amt := env * (0.25 + 0.95*shaft) * beamStrength * pulse
				if amt > 0.01 {
					s.addPx(x, y, bCol[0]*amt, bCol[1]*amt, bCol[2]*amt)
				}
			}
		}
		if sunStrengthGlobal > 0.35 {
			for mi := 0; mi < 24; mi++ {
				fm := float64(mi)
				mv := math.Mod(ihash(mi, 61)+loopT/LoopSec*(1+math.Mod(fm, 2)), 0.72) + 0.10
				mu := 0.20 + ihash(mi, 67)*0.36 + mv*0.22 + math.Sin(TAU*2*loopT/LoopSec+fm)*0.014
				mx := int(math.Round(mu * fpw))
				my := int(math.Round(mv * fph))
				glow := (0.4 + 0.6*math.Sin(TAU*4*loopT/LoopSec+fm*2.1)) * sunStrengthGlobal
				if glow > 0.2 {
					s.addPx(mx, my, 85*glow, 80*glow, 55*glow)
				}
			}
		}
	}

	// Pack into flat RGBA byte slice.
	for p, q := 0, 0; p < pw*ph*3; p, q = p+3, q+4 {
		s.rgba[q] = toU8(s.buf[p])
		s.rgba[q+1] = toU8(s.buf[p+1])
		s.rgba[q+2] = toU8(s.buf[p+2])
		s.rgba[q+3] = 255
	}
}

func main() {
	engine := newSim()

	js.Global().Set("__lakesideWasm", map[string]any{
		"loopSec": LoopSec,
		"fps":     FPS,
		"seasons": map[string]any{
			"summer": 3.4,
			"autumn": 15.2,
			"winter": 27.2,
		},
		"step": js.FuncOf(func(_ js.Value, args []js.Value) any {
			t := args[0].Float()
			pw := args[1].Int()
			ph := args[2].Int()
			pixelDst := args[3]
			seasonOverride := -1.0
			if len(args) > 4 && args[4].Type() == js.TypeNumber {
				seasonOverride = args[4].Float()
			}
			engine.resize(pw, ph)
			engine.step(t, seasonOverride)
			js.CopyBytesToJS(pixelDst, engine.rgba[:])
			return nil
		}),
	})

	select {}
}
