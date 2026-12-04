/**
 * What a walkthrough character is made of, kept apart from how he moves (pose.ts) and how he is drawn
 * (walk-character.tsx). A new character (a woman, a child, a family member) is a new CharacterLook: the
 * same skeleton with other limb lengths, other clothes and hair, and its own colours in
 * src/styles/walk-character.css (`.wc[data-look="<id>"]`). The walk itself is not rewritten.
 * Every character is drawn in the same detailed comic style; its rules (bold #2a2420 outline,
 * 2.25 units; one hard shadow tone per part; light from the top left; no gradients) are at the top of
 * that CSS file.
 *
 * All lengths are in the drawing's own units: the figure stands in a 120 × 224 box, feet on y = 216.
 */

/** The drawing box every character is drawn in (viewBox units). */
export const FIGURE_BOX = { width: 120, height: 224 } as const;

/** A place in the drawing: units across from the left edge and down from the top edge. */
export type Point = { across: number; down: number };

/** Joint places and limb lengths, standing still in side view (facing right). */
export type CharacterBuild = {
  /** The line the soles stand on. */
  ground: number;
  /** The top of the head (hair included), for sizing him in a scene. */
  crown: number;
  /** The hip joint the legs turn about. */
  hip: Point;
  thigh: number;
  shin: number;
  /** From the ankle joint down to the sole, and back to the heel and forward to the toe. */
  ankleToSole: number;
  heel: number;
  toe: number;
  /** The shoulder joint the arms turn about (side view). */
  shoulder: Point;
  upperArm: number;
  forearm: number;
  /** The shoulder joints seen from the front: the near side; the other is its mirror. */
  frontShoulder: Point;
};

/** The extension points for later characters. Each list has one member today. */
type HairStyle = "short-side-part";
type TopStyle = "shirt-rolled-sleeves";
type BottomStyle = "trousers";
type ShoeStyle = "loafers";
type FacialHair = "short-beard" | "none";

type CharacterOutfit = {
  hair: HairStyle;
  top: TopStyle;
  bottom: BottomStyle;
  shoes: ShoeStyle;
  facialHair: FacialHair;
  /** A wrist watch on the near wrist. */
  watch: boolean;
};

export type CharacterLook = {
  /** Picks the colours in walk-character.css (`data-look`). Lowercase words joined by hyphens. */
  id: string;
  build: CharacterBuild;
  outfit: CharacterOutfit;
};

/**
 * The one character for now (owner, 4 Dec 2026): an Indian man in his thirties, light blue shirt
 * with the sleeves rolled, beige trousers, brown loafers, short neat beard.
 */
export const MAN: CharacterLook = {
  id: "man",
  build: {
    ground: 216,
    crown: 10,
    hip: { across: 60, down: 114 },
    thigh: 50,
    shin: 45,
    ankleToSole: 7,
    heel: 6,
    toe: 19,
    shoulder: { across: 61, down: 66 },
    upperArm: 33,
    forearm: 29,
    frontShoulder: { across: 42, down: 65 },
  },
  outfit: {
    hair: "short-side-part",
    top: "shirt-rolled-sleeves",
    bottom: "trousers",
    shoes: "loafers",
    facialHair: "short-beard",
    watch: true,
  },
};
