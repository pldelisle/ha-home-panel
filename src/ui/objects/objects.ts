// The device tile's object set: the twenty-six drawings of spec 30 and the heating tiles as the inner markup of a 96 by 96 inline SVG, the one lazy chunk of the tile.
// Pattern: a lazy chunk of static data (ADR 0041, vite.config.ts `LAZY_SOURCES`): the tile asks for it with one `import()` when it first draws an
// object, and the browser keeps it. One style, three-quarter view and soft shading, no outlines: a thing is its light face, its shaded side and its top,
// and a ground shadow. A part has a class, never a colour: `.h .b .s .d .k` step from the lightest face to the darkest detail, `.gl` is glass and
// `.g` the part that lights (a lamp's bulb, a screen) with the tile's tone; the tile's own stylesheet gives each class its two tints, for a light and a dark surface.
// Must not: import anything (a chunk of the panel's own code that imports the panel file is counted by test/unit/dist.test.mjs, and this one needs nothing),
// carry a colour or a brand's artwork, or be read from outside the tile. The drawings are the panel's own; no third-party pictures are used (ADR 0044). The three Apple
// players (HomePod mini, HomePod, Apple TV, ADR 0078) are named for what the registry calls them, and drawn as their plain forms in this style, not copied from any picture, in the black finish (`.xh .x1 .x2 .x3 .xl`) they almost always come in.
import type {ObjectKey} from '../object-keys.ts';

// the ground shadow every object stands on
const GROUND = '<ellipse class="sh" cx="48" cy="88" rx="30" ry="4"/>';

const draw = (inner: string, ground = GROUND): string => ground + inner;

/** The drawings by key, as markup for the inside of `<svg viewBox="0 0 96 96">`. */
export const DRAWINGS: Readonly<Record<ObjectKey, string>> = {
  // a front door: a slab with its near edge showing, two raised panels, a handle
  door: draw(
    '<path class="d" d="M21 10 28 12V88L21 85Z"/>' +
      '<path class="b" d="M28 12 70 18V82L28 88Z"/>' +
      '<path class="s" d="M35 23 63 26V47L35 46Z"/>' +
      '<path class="s" d="M35 54 63 54V76L35 79Z"/>' +
      '<path class="h" opacity=".55" d="M35 23 63 26 63 29 35 26Z"/>' +
      '<path class="h" opacity=".55" d="M35 54 63 54 63 57 35 57Z"/>' +
      '<circle class="k" cx="64" cy="52" r="3"/>' +
      '<path class="k" d="M62 47 65.5 47.4V52H62Z"/>',
  ),
  // a table lamp: a drum shade that lights from under, a stem, a round foot
  lamp: draw(
    '<ellipse class="s" cx="48" cy="79" rx="18" ry="5"/>' +
      '<ellipse class="b" cx="48" cy="77" rx="18" ry="5"/>' +
      '<path class="d" d="M45 40H51V77H45Z"/>' +
      '<path class="s" d="M30 14H66L78 46H18Z"/>' +
      '<path class="b" d="M30 14H48V46H18Z"/>' +
      '<ellipse class="b" cx="48" cy="14" rx="18" ry="4"/>' +
      '<ellipse class="g" cx="48" cy="46" rx="30" ry="6.5"/>' +
      '<ellipse class="h" opacity=".5" cx="48" cy="14" rx="12" ry="2.4"/>',
  ),
  // a pendant: the cord, a canopy, a dome that lights from under
  ceilingLight: draw(
    '<path class="k" d="M47 8H49V34H47Z"/>' +
      '<ellipse class="d" cx="48" cy="8" rx="11" ry="3"/>' +
      '<path class="s" d="M18 62C18 44 31 34 48 34S78 44 78 62Z"/>' +
      '<path class="b" d="M18 62C18 44 31 34 48 34V62Z"/>' +
      '<path class="h" opacity=".55" d="M26 50C29 43 36 39 43 37 36 41 31 46 29 52Z"/>' +
      '<ellipse class="d" cx="48" cy="62" rx="30" ry="6"/>' +
      '<ellipse class="g" cx="48" cy="62" rx="24" ry="4.2"/>',
    '<ellipse class="sh" cx="48" cy="88" rx="22" ry="3.4"/>',
  ),
  // a recessed downlight: a thin ceiling line, a shallow can sunk in it with its trim, the lit lens, and the light falling in a cone below
  recessed: draw(
    '<path class="g" opacity=".28" d="M38 28H58L80 80H16Z"/>' +
      '<path class="g" opacity=".22" d="M42 28H54L66 62H30Z"/>' +
      '<rect class="k" x="6" y="12" width="84" height="3" rx="1.5"/>' +
      '<path class="s" d="M36 15H60L58 24H38Z"/>' +
      '<path class="b" d="M36 15H48V24H38Z"/>' +
      '<ellipse class="d" cx="48" cy="25" rx="14" ry="3.2"/>' +
      '<ellipse class="g" cx="48" cy="25.6" rx="10.5" ry="2.2"/>',
    '<ellipse class="sh" cx="48" cy="88" rx="26" ry="3.6"/>',
  ),
  // a wall lamp in three-quarter view: a slice of light wall receding to the right, a slim dark plate standing off it on a narrower back box (its face and its near side),
  // lit slits at both ends and, while it is on, two cones of light washing up and down the wall in the wall's own perspective; it hangs on the wall, so no ground shadow
  wallLamp: draw(
    '<path class="h" fill-opacity=".4" d="M10 6 86 17.4 86 78.6 10 90Z"/>' +
      '<path class="g on" fill-opacity=".12" d="M42 27.2 52 28 68 14.7 26 8.4Z"/>' +
      '<path class="g on" fill-opacity=".18" d="M42 27.2 52 28 63 16.2 31 11.7Z"/>' +
      '<path class="g on" fill-opacity=".26" d="M42 27.2 52 28 59 18.7 35 15.6Z"/>' +
      '<path class="g on" fill-opacity=".38" d="M42 27.2 52 28 55.5 22.1 38.5 20.2Z"/>' +
      '<path class="g on" fill-opacity=".12" d="M42 68.8 52 68 68 81.3 26 87.6Z"/>' +
      '<path class="g on" fill-opacity=".18" d="M42 68.8 52 68 63 79.8 31 84.3Z"/>' +
      '<path class="g on" fill-opacity=".26" d="M42 68.8 52 68 59 77.3 35 80.4Z"/>' +
      '<path class="g on" fill-opacity=".38" d="M42 68.8 52 68 55.5 73.9 38.5 75.8Z"/>' +
      '<path class="sh" d="M51 28.6 54 30.3 54 65.7 51 67.4Z"/>' +
      '<path class="k" d="M43 30.2 46 30.4 46 65.6 43 65.8Z"/>' +
      '<path class="k" d="M44 27.3 48 27.7 48 68.3 44 68.7Z"/>' +
      '<path class="sh" d="M44 27.3 48 27.7 48 68.3 44 68.7Z"/>' +
      '<path class="k" d="M48 27.7 58 28.5 58 67.5 48 68.3Z"/>' +
      '<path class="h" opacity=".14" d="M48 27.7 58 28.5 58 67.5 48 68.3Z"/>' +
      '<path class="h" opacity=".22" d="M48.8 29.9 50 30 50 66 48.8 66.1Z"/>' +
      '<path class="g" d="M48.6 27.7 57.4 28.5 57.4 29.4 48.6 28.7Z"/>' +
      '<path class="g" d="M48.6 67.3 57.4 66.6 57.4 67.5 48.6 68.3Z"/>',
    '',
  ),
  // a square smart thermostat on its wall plate: the plate with its edge, a round dark glass face, the set temperature lit
  thermostat: draw(
    '<path class="d" d="M74 22 79 18V74L74 79Z"/>' +
      '<path class="s" d="M17 22 22 18H79L74 22Z"/>' +
      '<rect class="b" x="17" y="22" width="57" height="57" rx="7"/>' +
      '<circle class="s" cx="45.5" cy="50.5" r="24.5"/>' +
      '<circle class="k" cx="45.5" cy="50.5" r="22.5"/>' +
      '<path class="h" opacity=".14" d="M27 37A22.5 22.5 0 0 1 62 33L30 66A22.5 22.5 0 0 1 27 37Z"/>' +
      '<path class="lg" style="stroke-width:2.4" d="M35 45.5A3.6 3.6 0 1 1 41 48.5L35 56H42.5M47.5 45.5A3.6 3.6 0 1 1 53.5 48.5L47.5 56H55"/>' +
      '<rect class="g" opacity=".7" x="41" y="61" width="9" height="1.8" rx=".9"/>',
    '<ellipse class="sh" cx="50" cy="90" rx="24" ry="3"/>',
  ),
  // a panel radiator on its wall pipes: six fins under a top grille, heat rising off it when it is on
  radiator: draw(
    '<path class="s" d="M12 28H84L90 21H18Z"/>' +
      '<path class="d" d="M84 28 90 21V70L84 76Z"/>' +
      [0, 1, 2, 3, 4, 5]
        .map(
          i =>
            `<rect class="b" x="${12 + i * 12.4}" y="28" width="9.6" height="48" rx="4.8"/>` +
            `<rect class="h" opacity=".5" x="${14 + i * 12.4}" y="30" width="2.4" height="40" rx="1.2"/>`,
        )
        .join('') +
      '<rect class="k" x="20" y="76" width="5" height="8" rx="1.5"/>' +
      '<rect class="k" x="72" y="76" width="5" height="8" rx="1.5"/>' +
      '<path class="lg on" d="M30 15C27 11 33 8 30 4M48 15C45 11 51 8 48 4M66 15C63 11 69 8 66 4"/>',
  ),
  // an electric baseboard along the floor: a long low case, its top slot, the thermostat knob at one end, heat rising off it when it is on
  baseboard: draw(
    '<path class="s" d="M6 58 11 53H91L86 58Z"/>' +
      '<path class="d" d="M86 58 91 53V75L86 80Z"/>' +
      '<rect class="b" x="6" y="58" width="80" height="22" rx="2"/>' +
      '<path class="k" d="M12 55.4H84L82.6 56.8H10.6Z"/>' +
      '<path class="h" opacity=".55" d="M8 60H84V62H8Z"/>' +
      '<rect class="s" x="73" y="65" width="9" height="9" rx="2"/>' +
      '<circle class="k" cx="77.5" cy="69.5" r="2.6"/>' +
      '<path class="lg on" d="M26 46C23 42 29 39 26 35M46 46C43 42 49 39 46 35M66 46C63 42 69 39 66 35"/>',
    '<ellipse class="sh" cx="48" cy="86" rx="42" ry="3.4"/>',
  ),
  // a wall convector: a tall flat panel, the louvres of its outlet across the top, a small light at its foot, heat rising off it when it is on
  convector: draw(
    '<path class="s" d="M14 30 20 25H86L80 30Z"/>' +
      '<path class="d" d="M80 30 86 25V71L80 76Z"/>' +
      '<rect class="b" x="14" y="30" width="66" height="46" rx="3"/>' +
      '<rect class="s" x="19" y="34" width="56" height="15" rx="2"/>' +
      '<path class="lk" d="M22 37.5H72M22 41.5H72M22 45.5H72"/>' +
      '<path class="h" opacity=".5" d="M19 52H75V54H19Z"/>' +
      '<circle class="g" cx="72" cy="70" r="1.9"/>' +
      '<path class="lg on" d="M30 20C27 16 33 13 30 9M47 20C44 16 50 13 47 9M64 20C61 16 67 13 64 9"/>',
    '<ellipse class="sh" cx="50" cy="88" rx="30" ry="3"/>',
  ),
  // a heat pump's indoor unit high on the wall: a long rounded case, the outlet and its flap underneath, a small display, warm air blowing down when it is on
  heatPump: draw(
    '<path class="s" d="M8 30 14 24H90L84 30Z"/>' +
      '<path class="d" d="M84 30 90 24V48L84 56Z"/>' +
      '<path class="b" d="M8 34A4 4 0 0 1 12 30H80A4 4 0 0 1 84 34V52A4 4 0 0 1 80 56H12A4 4 0 0 1 8 52Z"/>' +
      '<path class="h" opacity=".55" d="M12 32H80V34H12Z"/>' +
      '<rect class="k" x="14" y="51" width="64" height="5" rx="2"/>' +
      '<path class="s" d="M15 56H77L74 61H18Z"/>' +
      '<rect class="g" x="64" y="38" width="9" height="3.2" rx="1.6"/>' +
      '<path class="lg on" d="M28 66C25 70 31 73 28 77M46 66C43 70 49 73 46 77M64 66C61 70 67 73 64 77"/>',
    '<ellipse class="sh" cx="48" cy="90" rx="24" ry="2.6"/>',
  ),
  // a window with its roller blind part way down: the headrail, the slats and the bar
  blind: draw(
    '<path class="d" d="M14 10 20 14V82L14 78Z"/>' +
      '<rect class="s" x="20" y="14" width="62" height="68" rx="2"/>' +
      '<rect class="gl" x="25" y="19" width="52" height="58"/>' +
      '<path class="h" opacity=".4" d="M25 77 25 62 54 19H68L31 77Z"/>' +
      '<rect class="d" x="22" y="15" width="58" height="6" rx="3"/>' +
      '<rect class="b" x="25" y="21" width="52" height="30"/>' +
      '<path class="ln" d="M25 27H77M25 33H77M25 39H77M25 45H77"/>' +
      '<rect class="d" x="25" y="51" width="52" height="4" rx="2"/>' +
      '<path class="lk" d="M72 55V66"/>' +
      '<circle class="k" cx="72" cy="68" r="2.4"/>',
  ),
  // a garage door: the gable over four panels, a row of small lights
  garage: draw(
    '<path class="s" d="M8 30 48 10 88 30Z"/>' +
      '<path class="b" d="M48 10 88 30H48Z"/>' +
      '<path class="d" d="M88 30V84H82V30Z"/>' +
      '<rect class="b" x="14" y="30" width="68" height="54"/>' +
      '<path class="s" d="M14 43H82V45H14ZM14 57H82V59H14ZM14 71H82V73H14Z"/>' +
      '<rect class="gl" x="20" y="34" width="12" height="6" rx="1.5"/>' +
      '<rect class="gl" x="36" y="34" width="12" height="6" rx="1.5"/>' +
      '<rect class="gl" x="52" y="34" width="12" height="6" rx="1.5"/>' +
      '<rect class="gl" x="68" y="34" width="9" height="6" rx="1.5"/>' +
      '<rect class="k" x="42" y="76" width="12" height="3.4" rx="1.7"/>',
  ),
  // a smart plug: the body with its side, two pin sockets and a light
  plug: draw(
    '<path class="d" d="M70 28 78 22V68L70 74Z"/>' +
      '<rect class="b" x="20" y="18" width="50" height="56" rx="12"/>' +
      '<path class="h" opacity=".5" d="M26 30C26 24 31 22 36 22H52C45 24 34 26 30 36Z"/>' +
      '<circle class="s" cx="45" cy="42" r="14"/>' +
      '<rect class="k" x="37.5" y="36" width="3.4" height="11" rx="1.7"/>' +
      '<rect class="k" x="49.1" y="36" width="3.4" height="11" rx="1.7"/>' +
      '<circle class="g" cx="45" cy="64" r="3.2"/>',
  ),
  // a pedestal fan: the guard and its three blades, a neck and a round foot
  fan: draw(
    '<ellipse class="s" cx="48" cy="84" rx="19" ry="4.4"/>' +
      '<ellipse class="b" cx="48" cy="82" rx="19" ry="4.4"/>' +
      '<path class="d" d="M45 62H51V82H45Z"/>' +
      '<circle class="s" cx="50" cy="38" r="30"/>' +
      '<circle class="b" cx="48" cy="36" r="30"/>' +
      '<circle class="gl" cx="48" cy="36" r="25"/>' +
      '<path class="d" d="M48 36 48 13A25 25 0 0 1 68 27ZM48 36 68 47A25 25 0 0 1 48 61ZM48 36 28 47A25 25 0 0 1 28 25Z" opacity=".85"/>' +
      '<circle class="lk" cx="48" cy="36" r="13"/>' +
      '<circle class="lk" cx="48" cy="36" r="21"/>' +
      '<circle class="k" cx="48" cy="36" r="5"/>',
  ),
  // a tower air purifier: a tall rounded body, a grille near the top, a light ring near the foot
  purifier: draw(
    '<path class="s" d="M66 20C66 14 70 12 74 12V74C74 78 70 80 66 80Z"/>' +
      '<rect class="b" x="24" y="12" width="46" height="68" rx="12"/>' +
      '<ellipse class="h" cx="47" cy="14" rx="18" ry="3.6"/>' +
      '<path class="ln" d="M33 24H61M33 29H61M33 34H61M33 39H61M33 44H61"/>' +
      '<rect class="d" x="32" y="55" width="30" height="14" rx="7"/>' +
      '<rect class="g" x="35" y="60" width="24" height="4" rx="2"/>',
  ),
  // a smart speaker: a drum with a mesh side and a ring of light on its lid
  speaker: draw(
    '<path class="s" d="M26 28H70V70A22 8 0 0 1 26 70Z"/>' +
      '<path class="b" d="M26 28H48V78A22 8 0 0 1 26 70Z"/>' +
      '<path class="ln" d="M26 42H70M26 50H70M26 58H70M26 66H70" opacity=".7"/>' +
      '<ellipse class="b" cx="48" cy="28" rx="22" ry="8"/>' +
      '<ellipse class="lg" cx="48" cy="28" rx="15" ry="4.8"/>' +
      '<ellipse class="h" opacity=".5" cx="44" cy="26" rx="8" ry="2"/>',
  ),
  // a small round speaker in a black finish: a sphere a little wider than tall, its top cut flat into a dark touch surface that glows while it plays, a fine weave
  homePodMini: draw(
    '<path class="x2" d="M26.6 33A30 30 0 1 0 69.4 33Z"/>' +
      '<path class="x1" d="M26.6 33A30 30 0 0 0 40 82.9C30 77 25 66 25 54 25 45 27 38 30.5 33Z"/>' +
      '<path class="xh" opacity=".28" d="M22 50C23 42 27 37 31 34 28 40 27 46 27.5 54Z"/>' +
      '<path class="xl" opacity=".1" d="M20 46Q48 52 76 46M18.5 54Q48 60 77.5 54M20 62Q48 68 76 62M23.5 70Q48 76 72.5 70"/>' +
      '<ellipse class="x1" cx="48" cy="33" rx="21.4" ry="5.6"/>' +
      '<ellipse class="x3" cx="48" cy="33.4" rx="18.6" ry="4.5"/>' +
      '<ellipse class="g on" opacity=".85" cx="48" cy="33.4" rx="9" ry="2.2"/>' +
      '<ellipse class="xh" opacity=".35" cx="42" cy="31.8" rx="7" ry="1"/>',
    '<ellipse class="sh" cx="48" cy="87" rx="20" ry="3"/>',
  ),
  // a tall speaker in a black finish: a wide cylinder with fully rounded edges, a recessed touch surface on its top that glows while it plays, a fine weave
  homePod: draw(
    '<path class="x2" d="M22 34C22 27 33 22 48 22S74 27 74 34V73C74 81 62 85 48 85S22 81 22 73Z"/>' +
      '<path class="x1" d="M22 34C22 27 33 22 48 22C40 23 35 26 35 33V84C27 83 22 79 22 73Z"/>' +
      '<path class="xh" opacity=".25" d="M25 36C25 31 28 28 32 26 30 30 29 34 29 39V70C27 68 25 66 25 64Z"/>' +
      '<path class="xl" opacity=".1" d="M22 42Q48 48 74 42M22 51Q48 57 74 51M22 60Q48 66 74 60M22 69Q48 75 74 69M23 78Q48 83 73 78"/>' +
      '<ellipse class="x1" cx="48" cy="30" rx="24.5" ry="6.4"/>' +
      '<ellipse class="x3" cx="48" cy="30.6" rx="20.5" ry="5"/>' +
      '<ellipse class="g on" opacity=".85" cx="48" cy="30.6" rx="11" ry="2.6"/>' +
      '<ellipse class="xh" opacity=".3" cx="41" cy="28.4" rx="9" ry="1.1"/>',
    '<ellipse class="sh" cx="48" cy="87" rx="27" ry="3.2"/>',
  ),
  // a streaming box in a black finish: a small square box with round corners seen from a little above, its glossy top and a status light, and its silver remote lying in front
  appleTv: draw(
    '<rect class="x3" x="32" y="40" width="56" height="23" rx="11" ry="6.5"/>' +
      '<rect class="x2" x="32" y="36" width="56" height="15" rx="11" ry="5.5"/>' +
      '<path class="xh" opacity=".45" d="M40 37.6H78C72 39 56 39.8 44 39.8 40.6 39.8 39 38.6 40 37.6Z"/>' +
      '<path class="x1" opacity=".7" d="M32.4 45C34 49 38 51 43 51H77C82 51 86 49 87.6 45 87 49.5 82.5 52.4 77 52.4H43C37.5 52.4 33 49.5 32.4 45Z"/>' +
      '<circle class="g" cx="80" cy="57.5" r="1.3"/>' +
      '<path class="s" d="M10 76.5 54 71.5C56.5 71.2 58 72.3 58.2 74.2 58.4 76 57 77.4 54.6 77.7L10.6 82.7C8.1 83 6.6 81.9 6.4 80 6.2 78.1 7.6 76.8 10 76.5Z"/>' +
      '<path class="d" d="M6.4 80C6.6 81.9 8.1 83 10.6 82.7L54.6 77.7C57 77.4 58.4 76 58.2 74.2 58.3 75.8 57 77.4 54.6 77.9L10.6 83.4C8.1 83.7 6.5 82.2 6.4 80Z"/>' +
      '<path class="h" opacity=".5" d="M11 77.2 53.5 72.4C55 72.2 56 72.5 56.6 73.2L11.4 78.3C9.6 78.5 9.6 77.4 11 77.2Z"/>' +
      '<ellipse class="x3" cx="16" cy="78.6" rx="6" ry="3.2" transform="rotate(-6.5 16 78.6)"/>' +
      '<ellipse class="x1" cx="16" cy="78.6" rx="3.2" ry="1.7" transform="rotate(-6.5 16 78.6)"/>' +
      '<circle class="k" cx="27" cy="77.4" r="1.1"/>' +
      '<circle class="k" cx="33" cy="76.7" r="1.1"/>' +
      '<circle class="k" cx="39" cy="76" r="1.1"/>',
    '<ellipse class="sh" cx="60" cy="64" rx="30" ry="3"/><ellipse class="sh" cx="33" cy="84" rx="26" ry="2.2"/>',
  ),
  // a flat television on a stand: a thin bezel, a screen that glows when it is on, a reflection across the glass
  television: draw(
    '<rect class="k" x="10" y="18" width="76" height="48" rx="3.5"/>' +
      '<rect class="gl" x="13" y="21" width="70" height="42" rx="1.5"/>' +
      '<rect class="g on" opacity=".55" x="13" y="21" width="70" height="42" rx="1.5"/>' +
      '<path class="h" opacity=".4" d="M13 21H44L22 63H13Z"/>' +
      '<path class="d" d="M43 66H53V74H43Z"/>' +
      '<ellipse class="s" cx="48" cy="77" rx="20" ry="3.8"/>' +
      '<ellipse class="b" cx="48" cy="75.5" rx="20" ry="3.8"/>',
    '<ellipse class="sh" cx="48" cy="82" rx="26" ry="3.6"/>',
  ),
  // a dome camera on its mount: the wall plate, the base, the dome and a lens that looks out of it
  camera: draw(
    '<rect class="d" x="38" y="12" width="20" height="14" rx="3"/>' +
      '<path class="d" d="M45 24H51V38H45Z"/>' +
      '<ellipse class="s" cx="48" cy="66" rx="30" ry="9"/>' +
      '<path class="s" d="M18 62H78V66A30 9 0 0 1 18 66Z"/>' +
      '<ellipse class="b" cx="48" cy="62" rx="30" ry="9"/>' +
      '<path class="b" d="M22 62C22 44 33 34 48 34S74 44 74 62Z"/>' +
      '<path class="h" opacity=".5" d="M27 56C29 47 35 41 43 38 36 43 33 49 33 56Z"/>' +
      '<circle class="k" cx="58" cy="52" r="11"/>' +
      '<circle class="gl" cx="58" cy="52" r="6.6"/>' +
      '<circle class="h" opacity=".7" cx="55.6" cy="49.6" r="2"/>' +
      '<circle class="g" cx="70" cy="42" r="2.2"/>',
    '<ellipse class="sh" cx="48" cy="82" rx="28" ry="3.6"/>',
  ),
  // a small car, side on and a little from the front: the body, the cabin glass, two wheels and a headlight
  car: draw(
    '<path class="s" d="M8 66V56C8 52 11 50 15 49L28 46C33 36 40 31 49 31H62C70 31 77 36 82 45L88 48C91 49 92 51 92 55V66Z"/>' +
      '<path class="b" d="M8 58V56C8 52 11 50 15 49L28 46C33 36 40 31 49 31H62C70 31 77 36 82 45L88 48C91 49 92 51 92 55V58Z"/>' +
      '<path class="gl" d="M32 46C36 39 41 35 49 35H60C66 35 71 39 75 46Z"/>' +
      '<path class="d" d="M54 35 56 35 56 46 54 46Z"/>' +
      '<path class="h" opacity=".45" d="M33 45C37 39 42 36 49 36H52C45 39 40 42 38 45Z"/>' +
      '<rect class="g" x="86" y="52" width="6" height="4" rx="2"/>' +
      '<circle class="k" cx="27" cy="67" r="10"/>' +
      '<circle class="k" cx="74" cy="67" r="10"/>' +
      '<circle class="s" cx="27" cy="67" r="4.6"/>' +
      '<circle class="s" cx="74" cy="67" r="4.6"/>',
    '<ellipse class="sh" cx="50" cy="82" rx="42" ry="3.6"/>',
  ),
  // a wall charger for a car: the box with a light bar, the holster and a cable that loops to the handle
  charger: draw(
    '<path class="d" d="M66 22 74 17V66L66 72Z"/>' +
      '<rect class="b" x="24" y="14" width="42" height="58" rx="9"/>' +
      '<path class="h" opacity=".5" d="M29 24C29 19 33 17 37 17H50C43 19 34 22 32 30Z"/>' +
      '<rect class="g" x="32" y="24" width="26" height="4.4" rx="2.2"/>' +
      '<circle class="k" cx="45" cy="48" r="9"/>' +
      '<circle class="s" cx="45" cy="48" r="5"/>' +
      '<path class="lk" d="M45 57C45 74 66 82 72 70"/>' +
      '<rect class="d" x="68" y="56" width="11" height="17" rx="4" transform="rotate(14 73 64)"/>',
    '<ellipse class="sh" cx="48" cy="88" rx="26" ry="3.2"/>',
  ),
  // a water heater: a tall tank with its two pipes on top, a dial and a bar that lights with the heat
  waterHeater: draw(
    '<path class="s" d="M26 18H70V76A22 7 0 0 1 26 76Z"/>' +
      '<path class="b" d="M26 18H50V83A24 7 0 0 1 26 76Z"/>' +
      '<ellipse class="h" cx="48" cy="18" rx="22" ry="7"/>' +
      '<rect class="k" x="33" y="6" width="6" height="12" rx="2"/>' +
      '<rect class="k" x="57" y="6" width="6" height="12" rx="2"/>' +
      '<circle class="d" cx="48" cy="40" r="7.5"/>' +
      '<circle class="s" cx="48" cy="40" r="4.4"/>' +
      '<rect class="k" x="37" y="56" width="22" height="7" rx="3.5"/>' +
      '<rect class="g" x="39" y="58" width="14" height="3" rx="1.5"/>',
  ),
  // a robot vacuum: a low disc seen from above and a little from the side, with its button and its sensor
  vacuum: draw(
    '<path class="d" d="M12 56V64A36 14 0 0 0 84 64V56Z"/>' +
      '<ellipse class="s" cx="48" cy="56" rx="36" ry="15"/>' +
      '<ellipse class="b" cx="48" cy="52" rx="36" ry="15"/>' +
      '<ellipse class="s" cx="48" cy="52" rx="26" ry="9.6"/>' +
      '<circle class="h" cx="42" cy="51" r="7"/>' +
      '<circle class="g" cx="42" cy="51" r="3"/>' +
      '<circle class="k" cx="64" cy="48" r="5"/>' +
      '<circle class="gl" cx="64" cy="47.4" r="2.6"/>' +
      '<path class="lk" d="M16 60A34 13 0 0 0 80 60" opacity=".5"/>',
    '<ellipse class="sh" cx="48" cy="82" rx="38" ry="4.4"/>',
  ),
  // an alarm keypad: the panel with its screen, a keypad of twelve keys and a light
  alarm: draw(
    '<path class="d" d="M68 24 76 18V72L68 78Z"/>' +
      '<rect class="b" x="22" y="12" width="46" height="66" rx="8"/>' +
      '<rect class="k" x="29" y="19" width="32" height="14" rx="3"/>' +
      '<rect class="g" opacity=".8" x="32" y="23" width="14" height="3.6" rx="1.8"/>' +
      '<circle class="g" cx="56" cy="26" r="2.2"/>' +
      [0, 1, 2, 3]
        .flatMap(r => [0, 1, 2].map(c => `<circle class="s" cx="${33 + c * 12}" cy="${42 + r * 8.6}" r="3.3"/>`))
        .join('') +
      '<path class="h" opacity=".5" d="M26 20C26 15 29 14 33 14H45C38 16 31 19 29 27Z"/>',
  ),
};
