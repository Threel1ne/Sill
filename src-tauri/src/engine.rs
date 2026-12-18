//! Turns raw touchpad contacts into edge gestures.
//!
//! Coordinates are normalised to 0..1, with (0,0) at the top-left of the pad.
//! Only single-finger touches are considered; a second finger cancels the touch
//! so two-finger scrolling near an edge keeps working normally.

use std::time::{Duration, Instant};

#[derive(Clone, Copy, Debug)]
pub struct Contact {
    pub id: u32,
    pub tip: bool,
    pub x: f32,
    pub y: f32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Edge {
    Left,
    Right,
    Top,
    Bottom,
}

impl Edge {
    pub fn name(self) -> &'static str {
        match self {
            Edge::Left => "left",
            Edge::Right => "right",
            Edge::Top => "top",
            Edge::Bottom => "bottom",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Corner {
    TopLeft,
    TopRight,
    BottomLeft,
    BottomRight,
}

impl Corner {
    pub fn name(self) -> &'static str {
        match self {
            Corner::TopLeft => "tl",
            Corner::TopRight => "tr",
            Corner::BottomLeft => "bl",
            Corner::BottomRight => "br",
        }
    }
}

/// What the engine asks the app to do.
#[derive(Debug)]
pub enum Out {
    /// A finger landed somewhere that might become a gesture.
    TouchStart,
    /// The touch became a slide or swipe: freeze the pointer.
    HoldStart,
    /// The touch is over.
    TouchEnd,
    /// One step along a side edge. `dir` is +1 (up) or -1 (down).
    Step { edge: Edge, dir: i32 },
    /// A swipe along the top or bottom edge. `dir` is +1 (right) or -1 (left).
    Swipe { edge: Edge, dir: i32 },
    /// A corner was double-tapped.
    Corner(Corner),
}

/// Per-frame settings, built from the config.
pub struct Params {
    pub left: bool,
    pub right: bool,
    pub top: bool,
    pub bottom: bool,
    pub corners: [bool; 4],
    /// Side strip width (fraction of pad width).
    pub wx: f32,
    /// Top/bottom strip height (fraction of pad height).
    pub wy: f32,
    /// Side slides may only start in the bottom `active` fraction.
    pub active: f32,
    /// The required modifier key (if any) is held.
    pub key_ok: bool,
}

const CORNER_W: f32 = 0.14;
const CORNER_H: f32 = 0.20;
const DECIDE_DIST: f32 = 0.025;
const STEP_DIST: f32 = 0.042;
const SWIPE_DIST: f32 = 0.13;
const TAP_TIME: Duration = Duration::from_millis(320);
const TAP_TRAVEL: f32 = 0.03;
const DOUBLE_TAP: Duration = Duration::from_millis(450);

#[derive(Clone, Copy, PartialEq, Debug)]
enum Mode {
    Pending,
    Slide(Edge),
    Swipe(Edge),
    Done,
    Ignore,
}

struct Touch {
    id: u32,
    sx: f32,
    sy: f32,
    t0: Instant,
    mode: Mode,
    anchor: f32,
    travel: f32,
    side: Option<Edge>,
    flat: Option<Edge>,
    corner: Option<Corner>,
    announced: bool,
}

#[derive(Default)]
pub struct Engine {
    touch: Option<Touch>,
    multi: bool,
    last_tap: Option<(Corner, Instant)>,
}

impl Engine {
    pub fn reset(&mut self, out: &mut Vec<Out>) {
        if let Some(t) = self.touch.take() {
            if t.announced {
                out.push(Out::TouchEnd);
            }
        }
        self.multi = false;
    }

    pub fn frame(&mut self, contacts: &[Contact], p: &Params, out: &mut Vec<Out>) {
        let mut down = contacts.iter().filter(|c| c.tip);
        let first = down.next();
        let more = down.next().is_some();

        let Some(c) = first else {
            if let Some(t) = self.touch.take() {
                self.finish(t, out);
            }
            self.multi = false;
            return;
        };

        if more {
            if let Some(t) = self.touch.take() {
                if t.announced {
                    out.push(Out::TouchEnd);
                }
            }
            self.multi = true;
            return;
        }
        if self.multi {
            return;
        }

        match self.touch.as_ref().map(|t| t.id) {
            None => self.start(c, p, out),
            Some(id) if id != c.id => {
                if let Some(t) = self.touch.take() {
                    self.finish(t, out);
                }
                self.start(c, p, out);
            }
            Some(_) => self.update(c, p, out),
        }
    }

    fn start(&mut self, c: &Contact, p: &Params, out: &mut Vec<Out>) {
        let side = if p.left && c.x < p.wx && c.y >= 1.0 - p.active {
            Some(Edge::Left)
        } else if p.right && c.x > 1.0 - p.wx && c.y >= 1.0 - p.active {
            Some(Edge::Right)
        } else {
            None
        };
        let flat = if p.top && c.y < p.wy {
            Some(Edge::Top)
        } else if p.bottom && c.y > 1.0 - p.wy {
            Some(Edge::Bottom)
        } else {
            None
        };
        let corner = match (c.x < CORNER_W, c.x > 1.0 - CORNER_W, c.y < CORNER_H, c.y > 1.0 - CORNER_H) {
            (true, _, true, _) => Some(Corner::TopLeft),
            (_, true, true, _) => Some(Corner::TopRight),
            (true, _, _, true) => Some(Corner::BottomLeft),
            (_, true, _, true) => Some(Corner::BottomRight),
            _ => None,
        }
        .filter(|k| p.corners[*k as usize]);

        let interesting = side.is_some() || flat.is_some() || corner.is_some();
        if interesting {
            out.push(Out::TouchStart);
        }
        self.touch = Some(Touch {
            id: c.id,
            sx: c.x,
            sy: c.y,
            t0: Instant::now(),
            mode: if interesting { Mode::Pending } else { Mode::Ignore },
            anchor: 0.0,
            travel: 0.0,
            side,
            flat,
            corner,
            announced: interesting,
        });
    }

    fn update(&mut self, c: &Contact, p: &Params, out: &mut Vec<Out>) {
        let Some(t) = self.touch.as_mut() else { return };
        let dx = c.x - t.sx;
        let dy = c.y - t.sy;
        t.travel = t.travel.max((dx * dx + dy * dy).sqrt());

        if t.mode == Mode::Pending && t.travel > DECIDE_DIST {
            let vertical = dy.abs() > dx.abs();
            t.mode = match (vertical, t.side, t.flat) {
                _ if !p.key_ok => Mode::Ignore,
                (true, Some(e), _) => {
                    t.anchor = t.sy;
                    out.push(Out::HoldStart);
                    Mode::Slide(e)
                }
                (false, _, Some(e)) => {
                    t.anchor = t.sx;
                    out.push(Out::HoldStart);
                    Mode::Swipe(e)
                }
                _ => Mode::Ignore,
            };
        }

        match t.mode {
            Mode::Slide(edge) => {
                while t.anchor - c.y >= STEP_DIST {
                    t.anchor -= STEP_DIST;
                    out.push(Out::Step { edge, dir: 1 });
                }
                while c.y - t.anchor >= STEP_DIST {
                    t.anchor += STEP_DIST;
                    out.push(Out::Step { edge, dir: -1 });
                }
            }
            Mode::Swipe(edge) => {
                let d = c.x - t.anchor;
                if d.abs() >= SWIPE_DIST {
                    out.push(Out::Swipe { edge, dir: if d > 0.0 { 1 } else { -1 } });
                    t.mode = Mode::Done;
                }
            }
            _ => {}
        }
    }

    fn finish(&mut self, t: Touch, out: &mut Vec<Out>) {
        if t.announced {
            out.push(Out::TouchEnd);
        }
        if t.mode != Mode::Pending || t.travel > TAP_TRAVEL || t.t0.elapsed() > TAP_TIME {
            return;
        }
        let Some(corner) = t.corner else { return };
        let now = Instant::now();
        match self.last_tap {
            Some((prev, at)) if prev == corner && now.duration_since(at) <= DOUBLE_TAP => {
                self.last_tap = None;
                out.push(Out::Corner(corner));
            }
            _ => self.last_tap = Some((corner, now)),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn params() -> Params {
        Params {
            left: true,
            right: true,
            top: true,
            bottom: true,
            corners: [true; 4],
            wx: 0.07,
            wy: 0.1,
            active: 1.0,
            key_ok: true,
        }
    }

    fn touch(x: f32, y: f32) -> [Contact; 1] {
        [Contact { id: 1, tip: true, x, y }]
    }

    fn lift() -> [Contact; 1] {
        [Contact { id: 1, tip: false, x: 0.0, y: 0.0 }]
    }

    #[test]
    fn right_edge_slide_up_steps() {
        let mut e = Engine::default();
        let p = params();
        let mut out = vec![];
        e.frame(&touch(0.97, 0.8), &p, &mut out);
        for i in 1..=20 {
            e.frame(&touch(0.97, 0.8 - i as f32 * 0.02), &p, &mut out);
        }
        let ups = out.iter().filter(|o| matches!(o, Out::Step { edge: Edge::Right, dir: 1 })).count();
        assert!(ups >= 8, "got {ups} steps: {out:?}");
        assert!(out.iter().any(|o| matches!(o, Out::HoldStart)));
    }

    #[test]
    fn middle_of_pad_is_ignored() {
        let mut e = Engine::default();
        let p = params();
        let mut out = vec![];
        e.frame(&touch(0.5, 0.5), &p, &mut out);
        e.frame(&touch(0.5, 0.2), &p, &mut out);
        e.frame(&lift(), &p, &mut out);
        assert!(out.is_empty(), "{out:?}");
    }

    #[test]
    fn horizontal_move_from_side_edge_is_not_a_slide() {
        let mut e = Engine::default();
        let p = params();
        let mut out = vec![];
        e.frame(&touch(0.97, 0.5), &p, &mut out);
        e.frame(&touch(0.80, 0.5), &p, &mut out);
        e.frame(&touch(0.60, 0.48), &p, &mut out);
        assert!(!out.iter().any(|o| matches!(o, Out::Step { .. } | Out::HoldStart)), "{out:?}");
    }

    #[test]
    fn bottom_swipe_right_fires_once() {
        let mut e = Engine::default();
        let p = params();
        let mut out = vec![];
        e.frame(&touch(0.3, 0.96), &p, &mut out);
        for i in 1..=20 {
            e.frame(&touch(0.3 + i as f32 * 0.03, 0.96), &p, &mut out);
        }
        let n = out.iter().filter(|o| matches!(o, Out::Swipe { edge: Edge::Bottom, dir: 1 })).count();
        assert_eq!(n, 1, "{out:?}");
    }

    #[test]
    fn corner_double_tap() {
        let mut e = Engine::default();
        let p = params();
        let mut out = vec![];
        for _ in 0..2 {
            e.frame(&touch(0.97, 0.03), &p, &mut out);
            e.frame(&lift(), &p, &mut out);
        }
        assert!(out.iter().any(|o| matches!(o, Out::Corner(Corner::TopRight))), "{out:?}");
    }

    #[test]
    fn second_finger_cancels() {
        let mut e = Engine::default();
        let p = params();
        let mut out = vec![];
        e.frame(&touch(0.97, 0.8), &p, &mut out);
        let two = [
            Contact { id: 1, tip: true, x: 0.97, y: 0.7 },
            Contact { id: 2, tip: true, x: 0.8, y: 0.7 },
        ];
        e.frame(&two, &p, &mut out);
        e.frame(&touch(0.97, 0.2), &p, &mut out);
        assert!(!out.iter().any(|o| matches!(o, Out::Step { .. })), "{out:?}");
    }

    #[test]
    fn active_area_blocks_top_half_start() {
        let mut e = Engine::default();
        let mut p = params();
        p.active = 0.5;
        p.top = false;
        p.corners = [false; 4];
        let mut out = vec![];
        e.frame(&touch(0.97, 0.3), &p, &mut out);
        e.frame(&touch(0.97, 0.1), &p, &mut out);
        assert!(out.is_empty(), "{out:?}");
    }
}
