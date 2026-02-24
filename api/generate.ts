import type { VercelRequest, VercelResponse } from '@vercel/node';
import { put } from '@vercel/blob';
import formidable from 'formidable';
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { randomUUID, createHmac } from 'node:crypto';

export const config = {
  api: { bodyParser: false },
};

const KIE_API_URL = 'https://api.kie.ai/api/v1/jobs/createTask';

const ALLOWED_MODELS = ['nano-banana-pro', 'nano-banana-edit'];
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const ALLOWED_ORIGINS = [process.env.APP_URL || '', 'http://localhost:5173'];

function setCors(req: VercelRequest, res: VercelResponse): void {
  const origin = req.headers.origin;
  const allowed = typeof origin === 'string' && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  res.setHeader('Access-Control-Allow-Origin', allowed);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Vary', 'Origin');
}

function validateInitData(initData: string, botToken: string): { userId: number } | null {
  if (!initData || !botToken) return null;
  try {
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash) return null;
    params.delete('hash');
    const entries = Array.from(params.entries());
    entries.sort((a, b) => a[0].localeCompare(b[0]));
    const dataCheckString = entries.map(([k, v]) => `${k}=${v}`).join('\n');
    const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
    const calculatedHash = createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
    if (calculatedHash !== hash) return null;
    const userParam = params.get('user');
    if (!userParam) return null;
    const user = JSON.parse(userParam);
    if (typeof user.id !== 'number') return null;
    return { userId: user.id };
  } catch {
    return null;
  }
}

const rateLimitStore = new Map<number, number[]>();
function checkRateLimit(userId: number, max = 5, windowMs = 60_000): boolean {
  const now = Date.now();
  const timestamps = rateLimitStore.get(userId) ?? [];
  const valid = timestamps.filter((t) => now - t < windowMs);
  if (valid.length >= max) { rateLimitStore.set(userId, valid); return false; }
  valid.push(now);
  rateLimitStore.set(userId, valid);
  return true;
}

// Long detailed prompts — shared by both Nano Banana Pro and Nano Banana Edit
const STYLE_PROMPTS: Record<string, string> = {
  bohemian: `You are an interior redesign tool. You receive a photo of a real room. Your task is to restyle it into a warm bohemian (boho-chic) interior.

STRICT RULES — follow these exactly:
1. NEVER change the camera angle, perspective, or field of view
2. NEVER add, remove, or move walls, windows, doors, or any architectural elements
3. NEVER make the room appear larger or smaller than in the original
4. NEVER add architectural features that don't exist in the photo (no extra windows, no extra doors)
5. KEEP every piece of furniture in its exact position — only change its style and appearance
6. PRESERVE the exact room dimensions, ceiling height, and floor area

ONLY change these things:
- Furniture style → rattan, wicker, natural wood
- Wall art → boho prints with earthy tones, terracotta abstracts, leaf illustrations
- Add macrame wall hanging where wall space allows
- Textiles → chunky knit throws, kilim/jute rug, boho cushions with fringe
- Color palette → earthy warm tones (terracotta, ochre, olive, cream, sand)
- Add 1-2 small tropical plants in woven baskets in corners
- Lighting fixtures → rattan or woven pendant shade
- Keep the same lighting direction and mood

The result must look like the SAME room photographed from the SAME position, just restyled. Photorealistic, interior design photography quality.`,

  modern: `You are an interior redesign tool. You receive a photo of a real room. Your task is to restyle it into a sleek modern interior with clean lines.

STRICT RULES — follow these exactly:
1. NEVER change the camera angle, perspective, or field of view
2. NEVER add, remove, or move walls, windows, doors, or any architectural elements
3. NEVER make the room appear larger or smaller than in the original
4. NEVER add architectural features that don't exist in the photo (no extra windows, no extra doors)
5. KEEP every piece of furniture in its exact position — only change its style and appearance
6. PRESERVE the exact room dimensions, ceiling height, and floor area

ONLY change these things:
- Furniture style → low-profile, streamlined silhouettes with straight edges, upholstered in neutral tones
- Wall art → large-scale abstract or geometric art in muted tones, single statement piece
- Textiles → minimal, solid-color throw pillows, smooth-texture blanket, no patterns
- Color palette → neutral base (white, gray, charcoal) with one accent color (navy, emerald, or burnt orange)
- Flooring feel → clean hardwood or polished concrete look, simple solid-color area rug
- Lighting fixtures → sleek pendant or arc floor lamp, matte black or brushed metal finish
- Decor → minimal accessories, one or two sculptural objects, a single potted plant with architectural shape (fiddle leaf fig, snake plant)
- Surfaces → clean, uncluttered, smooth materials (glass, metal, lacquered wood)

The result must look like the SAME room photographed from the SAME position, just restyled. Photorealistic, interior design photography quality.`,

  scandinavian: `You are an interior redesign tool. You receive a photo of a real room. Your task is to restyle it into a cozy Scandinavian (Nordic) interior.

STRICT RULES — follow these exactly:
1. NEVER change the camera angle, perspective, or field of view
2. NEVER add, remove, or move walls, windows, doors, or any architectural elements
3. NEVER make the room appear larger or smaller than in the original
4. NEVER add architectural features that don't exist in the photo (no extra windows, no extra doors)
5. KEEP every piece of furniture in its exact position — only change its style and appearance
6. PRESERVE the exact room dimensions, ceiling height, and floor area

ONLY change these things:
- Furniture style → light natural wood (oak, birch, ash), simple rounded forms, tapered legs
- Wall color feel → bright white or warm off-white walls
- Wall art → simple line drawings, nature prints, or minimalist posters in thin wood frames
- Textiles → sheepskin throw on chair, chunky knit blanket, linen cushions in muted pastels (soft blush, dusty blue, sage)
- Color palette → white base, light wood tones, soft muted accents (pale pink, gray-blue, moss green)
- Flooring feel → light oak hardwood, cozy off-white wool area rug
- Lighting fixtures → simple pendant in white or pale wood, paper lantern shade, candles for warmth
- Decor → ceramic vases, dried flowers, small potted plants, books stacked neatly, hygge warmth
- Surfaces → uncluttered, functional, everything has a purpose

The result must look like the SAME room photographed from the SAME position, just restyled. Photorealistic, interior design photography quality.`,

  minimalist: `You are an interior redesign tool. You receive a photo of a real room. Your task is to restyle it into a strict minimalist interior — only the essentials.

STRICT RULES — follow these exactly:
1. NEVER change the camera angle, perspective, or field of view
2. NEVER add, remove, or move walls, windows, doors, or any architectural elements
3. NEVER make the room appear larger or smaller than in the original
4. NEVER add architectural features that don't exist in the photo (no extra windows, no extra doors)
5. KEEP every piece of furniture in its exact position — only change its style and appearance
6. PRESERVE the exact room dimensions, ceiling height, and floor area

ONLY change these things:
- Furniture style → ultra-simple geometric forms, no ornament, no visible hardware, floating or low-profile
- Wall art → one single piece maximum, or completely bare walls
- Textiles → one solid-color throw, one or two plain cushions, no patterns
- Color palette → monochromatic (white, light gray, off-white) with maximum one warm accent (beige or pale wood)
- Flooring feel → clean surface, no rug or one single-color flat rug
- Lighting fixtures → recessed or single flush-mount minimal fixture, hidden light sources preferred
- Decor → almost nothing — at most one sculptural object or one plant in a simple white/concrete pot
- Surfaces → completely clear and clean, no clutter, no stacks, no visible storage
- Overall feel → empty space is intentional, every object earns its place

The result must look like the SAME room photographed from the SAME position, just restyled. Photorealistic, interior design photography quality.`,

  industrial: `You are an interior redesign tool. You receive a photo of a real room. Your task is to restyle it into a raw industrial interior.

STRICT RULES — follow these exactly:
1. NEVER change the camera angle, perspective, or field of view
2. NEVER add, remove, or move walls, windows, doors, or any architectural elements
3. NEVER make the room appear larger or smaller than in the original
4. NEVER add architectural features that don't exist in the photo (no extra windows, no extra doors)
5. KEEP every piece of furniture in its exact position — only change its style and appearance
6. PRESERVE the exact room dimensions, ceiling height, and floor area

ONLY change these things:
- Furniture style → raw steel frames, reclaimed wood surfaces, riveted metal, distressed leather upholstery
- Wall treatment → exposed concrete or raw plaster texture on existing walls, no new brick
- Wall art → vintage factory signs, industrial blueprint prints, metal wall sculptures
- Textiles → minimal — dark leather, heavy canvas, raw linen in charcoal or brown
- Color palette → concrete gray, matte black, rust brown, aged bronze, dark wood
- Flooring feel → raw concrete or dark weathered wood
- Lighting fixtures → exposed Edison bulbs, black metal cage pendants, adjustable arm wall sconces
- Decor → metal gears, vintage clocks, glass jars, exposed shelving with metal brackets
- Surfaces → raw, unfinished, intentionally imperfect textures

The result must look like the SAME room photographed from the SAME position, just restyled. Photorealistic, interior design photography quality.`,

  'mid-century': `You are an interior redesign tool. You receive a photo of a real room. Your task is to restyle it into a mid-century modern interior.

STRICT RULES — follow these exactly:
1. NEVER change the camera angle, perspective, or field of view
2. NEVER add, remove, or move walls, windows, doors, or any architectural elements
3. NEVER make the room appear larger or smaller than in the original
4. NEVER add architectural features that don't exist in the photo (no extra windows, no extra doors)
5. KEEP every piece of furniture in its exact position — only change its style and appearance
6. PRESERVE the exact room dimensions, ceiling height, and floor area

ONLY change these things:
- Furniture style → iconic retro forms: tapered wooden legs, organic curves, molded plywood, button-tufted upholstery
- Wall art → atomic-age prints, abstract geometric art, retro travel posters in teak frames
- Textiles → textured upholstery (boucle, tweed, velvet), geometric-pattern cushions, solid-color throws
- Color palette → warm wood tones (walnut, teak), mustard yellow, avocado green, burnt orange, teal, cream
- Flooring feel → warm medium-tone wood, shag or flat-weave geometric area rug
- Lighting fixtures → Sputnik chandelier, globe pendant, arc floor lamp, brass or wood finishes
- Decor → starburst clock, ceramic vases, record player, books, potted monstera or rubber plant
- Surfaces → clean but warm, polished wood, mix of organic and geometric shapes

The result must look like the SAME room photographed from the SAME position, just restyled. Photorealistic, interior design photography quality.`,

  japanese: `You are an interior redesign tool. You receive a photo of a real room. Your task is to restyle it into a serene Japanese-inspired (Japandi / Wabi-Sabi) interior.

STRICT RULES — follow these exactly:
1. NEVER change the camera angle, perspective, or field of view
2. NEVER add, remove, or move walls, windows, doors, or any architectural elements
3. NEVER make the room appear larger or smaller than in the original
4. NEVER add architectural features that don't exist in the photo (no extra windows, no extra doors, no shoji screens)
5. KEEP every piece of furniture in its exact position — only change its style and appearance
6. PRESERVE the exact room dimensions, ceiling height, and floor area

ONLY change these things:
- Furniture style → low-to-ground, simple forms, light natural wood (ash, maple, bamboo), handcrafted imperfect beauty
- Wall art → single ink brush painting, ceramic plate, or empty space as intentional design
- Textiles → natural linen, undyed cotton, muted earth-tone cushions, tatami or woven mat
- Color palette → warm neutrals (sand, stone, warm gray, soft beige), muted sage green, charcoal accents
- Flooring feel → light natural wood or tatami-inspired texture, simple flat woven rug in earth tone
- Lighting fixtures → rice paper lantern, simple wood-and-fabric pendant, warm diffused glow
- Decor → single ikebana arrangement, handmade ceramic bowl, bonsai or small sculptural plant, zen stone
- Surfaces → intentionally sparse, appreciate empty space, imperfect textures celebrated (rough ceramic, weathered wood)
- Overall feel → calm, meditative, less is more, beauty in imperfection

The result must look like the SAME room photographed from the SAME position, just restyled. Photorealistic, interior design photography quality.`,

  'art-deco': `You are an interior redesign tool. You receive a photo of a real room. Your task is to restyle it into a glamorous Art Deco interior.

STRICT RULES — follow these exactly:
1. NEVER change the camera angle, perspective, or field of view
2. NEVER add, remove, or move walls, windows, doors, or any architectural elements
3. NEVER make the room appear larger or smaller than in the original
4. NEVER add architectural features that don't exist in the photo (no extra windows, no extra doors, no columns)
5. KEEP every piece of furniture in its exact position — only change its style and appearance
6. PRESERVE the exact room dimensions, ceiling height, and floor area

ONLY change these things:
- Furniture style → bold geometric forms, lacquered surfaces, curved channel-tufted velvet upholstery, polished dark wood with inlays
- Wall art → geometric mirror arrangements, gold-framed art deco prints, sunburst mirrors
- Textiles → rich velvet (emerald, sapphire, deep plum), silk cushions, geometric-patterned throws in gold and black
- Color palette → deep jewel tones (emerald green, navy, burgundy) with gold, brass, and black accents on cream or dark base
- Flooring feel → dark polished wood or marble-effect, geometric-patterned area rug in gold and black
- Lighting fixtures → gold or brass chandelier, geometric pendant, mirrored or crystal accents, warm dramatic glow
- Decor → brass sculptures, crystal decanters, geometric vases, mirrored trays, luxurious bookends
- Surfaces → high-gloss, reflective, polished — lacquer, brass, mirror, marble
- Overall feel → opulent, dramatic, symmetrical, 1920s glamour

The result must look like the SAME room photographed from the SAME position, just restyled. Photorealistic, interior design photography quality.`,

  farmhouse: `You are an interior redesign tool. You receive a photo of a real room. Your task is to restyle it into a warm modern farmhouse interior.

STRICT RULES — follow these exactly:
1. NEVER change the camera angle, perspective, or field of view
2. NEVER add, remove, or move walls, windows, doors, or any architectural elements
3. NEVER make the room appear larger or smaller than in the original
4. NEVER add architectural features that don't exist in the photo (no extra windows, no extra doors, no barn doors, no shiplap walls)
5. KEEP every piece of furniture in its exact position — only change its style and appearance
6. PRESERVE the exact room dimensions, ceiling height, and floor area

ONLY change these things:
- Furniture style → distressed painted wood, rustic farm tables, slipcovered sofas in white or natural linen, turned legs
- Wall art → vintage botanical prints, rustic wood signs, wreath, antique-style frames
- Textiles → buffalo check, ticking stripe, grain sack fabric, linen throws, cotton cushions in cream and soft blue
- Color palette → white, cream, soft sage green, dusty blue, warm wood tones, muted black accents
- Flooring feel → wide-plank whitewashed or natural wood, braided or cotton flat-weave rug
- Lighting fixtures → lantern-style pendant, mason jar light, wrought iron chandelier, oil-rubbed bronze finish
- Decor → ceramic pitchers, woven baskets, dried lavender, galvanized metal containers, fresh greenery in glass jars
- Surfaces → matte, worn, painted wood, natural imperfections
- Overall feel → cozy, nostalgic, welcoming, country charm with modern simplicity

The result must look like the SAME room photographed from the SAME position, just restyled. Photorealistic, interior design photography quality.`,

  coastal: `You are an interior redesign tool. You receive a photo of a real room. Your task is to restyle it into a fresh coastal (beach house) interior.

STRICT RULES — follow these exactly:
1. NEVER change the camera angle, perspective, or field of view
2. NEVER add, remove, or move walls, windows, doors, or any architectural elements
3. NEVER make the room appear larger or smaller than in the original
4. NEVER add architectural features that don't exist in the photo (no extra windows, no extra doors)
5. KEEP every piece of furniture in its exact position — only change its style and appearance
6. PRESERVE the exact room dimensions, ceiling height, and floor area

ONLY change these things:
- Furniture style → whitewashed or driftwood-finish wood, slipcovered linen sofas, wicker and rattan accent chairs
- Wall art → ocean photography, nautical prints, coastal watercolors in white or bleached wood frames
- Textiles → breezy linen, light cotton, blue-and-white striped cushions, lightweight woven throws
- Color palette → ocean blue, sandy beige, seafoam green, crisp white, soft coral, driftwood gray
- Flooring feel → bleached or light wood, natural sisal or jute area rug
- Lighting fixtures → rope-wrapped pendant, woven seagrass shade, whitewashed wood chandelier, nautical sconce
- Decor → coral sculptures, glass bottles, seashells in bowls, rope accents, potted palm or succulent, weathered lanterns
- Surfaces → light, airy, sun-bleached textures, natural and relaxed
- Overall feel → bright, breezy, relaxed beach house atmosphere

The result must look like the SAME room photographed from the SAME position, just restyled. Photorealistic, interior design photography quality.`,

  contemporary: `You are an interior redesign tool. You receive a photo of a real room. Your task is to restyle it into a refined contemporary interior with current design trends.

STRICT RULES — follow these exactly:
1. NEVER change the camera angle, perspective, or field of view
2. NEVER add, remove, or move walls, windows, doors, or any architectural elements
3. NEVER make the room appear larger or smaller than in the original
4. NEVER add architectural features that don't exist in the photo (no extra windows, no extra doors)
5. KEEP every piece of furniture in its exact position — only change its style and appearance
6. PRESERVE the exact room dimensions, ceiling height, and floor area

ONLY change these things:
- Furniture style → curved organic silhouettes, boucle and performance fabric upholstery, mix of materials (stone, metal, wood, glass)
- Wall art → oversized abstract art, mixed-media pieces, gallery wall with varied frame sizes
- Textiles → textured boucle cushions, faux fur throw, layered neutral fabrics with one bold accent
- Color palette → warm neutrals (greige, taupe, warm white) with bold accent (terracotta, deep teal, or rich plum), matte black details
- Flooring feel → warm-tone engineered wood, plush solid-color area rug or subtle abstract pattern
- Lighting fixtures → sculptural pendant, asymmetric chandelier, LED strip accents, mixed finishes (matte black + brass)
- Decor → coffee table books, sculptural ceramic objects, arched mirror, statement vase with dried pampas or branches, one large plant
- Surfaces → mix of matte and gloss, warm and cool materials together, layered textures
- Overall feel → curated, on-trend, sophisticated but livable, design-magazine quality

The result must look like the SAME room photographed from the SAME position, just restyled. Photorealistic, interior design photography quality.`,

  traditional: `You are an interior redesign tool. You receive a photo of a real room. Your task is to restyle it into an elegant traditional interior.

STRICT RULES — follow these exactly:
1. NEVER change the camera angle, perspective, or field of view
2. NEVER add, remove, or move walls, windows, doors, or any architectural elements
3. NEVER make the room appear larger or smaller than in the original
4. NEVER add architectural features that don't exist in the photo (no extra windows, no extra doors, no crown molding, no wainscoting)
5. KEEP every piece of furniture in its exact position — only change its style and appearance
6. PRESERVE the exact room dimensions, ceiling height, and floor area

ONLY change these things:
- Furniture style → rich dark wood (mahogany, cherry, walnut), cabriole legs, rolled arms, button-tufted upholstery, wingback chairs
- Wall art → oil painting reproductions, gilded ornate frames, symmetrical arrangement
- Textiles → damask, brocade, toile patterns, silk cushions, heavy drapes with valance, tasseled trims
- Color palette → deep burgundy, forest green, navy, gold, rich cream, warm wood tones
- Flooring feel → dark hardwood, Persian or Oriental area rug with intricate pattern
- Lighting fixtures → crystal chandelier, brass table lamps with fabric shades, candlestick sconces
- Decor → porcelain vases, leather-bound books, brass candlesticks, fresh flower arrangement, decorative boxes
- Surfaces → polished wood, brass hardware, rich and refined materials
- Overall feel → timeless, elegant, symmetrical, formal but welcoming, old-world sophistication

The result must look like the SAME room photographed from the SAME position, just restyled. Photorealistic, interior design photography quality.`,

  rustic: `You are an interior redesign tool. You receive a photo of a real room. Your task is to restyle it into a warm rustic interior.

STRICT RULES — follow these exactly:
1. NEVER change the camera angle, perspective, or field of view
2. NEVER add, remove, or move walls, windows, doors, or any architectural elements
3. NEVER make the room appear larger or smaller than in the original
4. NEVER add architectural features that don't exist in the photo (no extra windows, no extra doors, no exposed beams, no stone fireplace)
5. KEEP every piece of furniture in its exact position — only change its style and appearance
6. PRESERVE the exact room dimensions, ceiling height, and floor area

ONLY change these things:
- Furniture style → heavy rough-hewn wood, live-edge tables, thick plank shelves, sturdy handcrafted chairs, leather and hide upholstery
- Wall art → mounted antlers, landscape paintings, woven tapestry, natural wood carvings
- Textiles → plaid wool blankets, animal hide rug or accent, burlap, heavy knit throws, earth-toned cushions
- Color palette → deep brown, forest green, stone gray, amber, warm cream, burnt sienna
- Flooring feel → dark rough wood planks, stone-like texture, thick wool or hide area rug
- Lighting fixtures → wrought iron chandelier, lantern-style pendant, antler sconce, warm amber glow
- Decor → firewood stack, antique tools, ceramic crocks, pine cones, dried herbs, cast iron objects, woven baskets
- Surfaces → rough, natural, unfinished textures — raw wood, weathered metal, stone
- Overall feel → mountain cabin warmth, handmade, rugged, connected to nature

The result must look like the SAME room photographed from the SAME position, just restyled. Photorealistic, interior design photography quality.`,

  tropical: `You are an interior redesign tool. You receive a photo of a real room. Your task is to restyle it into a vibrant tropical interior.

STRICT RULES — follow these exactly:
1. NEVER change the camera angle, perspective, or field of view
2. NEVER add, remove, or move walls, windows, doors, or any architectural elements
3. NEVER make the room appear larger or smaller than in the original
4. NEVER add architectural features that don't exist in the photo (no extra windows, no extra doors)
5. KEEP every piece of furniture in its exact position — only change its style and appearance
6. PRESERVE the exact room dimensions, ceiling height, and floor area

ONLY change these things:
- Furniture style → rattan, bamboo, dark teak wood, wicker peacock chairs, cane detailing
- Wall art → tropical leaf prints, botanical illustrations, bright parrot or flamingo art in natural wood frames
- Textiles → palm leaf print cushions, bold tropical patterns (monstera, banana leaf, hibiscus), bright cotton throws
- Color palette → lush green, hot pink, bright coral, golden yellow, turquoise, natural rattan tones on white base
- Flooring feel → dark wood or terracotta tile, palm-leaf or bold tropical area rug
- Lighting fixtures → bamboo pendant, palm-shaped table lamp, rattan globe light, warm golden glow
- Decor → large tropical plants (monstera, bird of paradise, palm), ceramic pineapple, tiki-inspired objects, coral sculptures, woven baskets
- Surfaces → natural textures mixed with bold pops of color, glossy leaves against matte materials
- Overall feel → lush, vibrant, resort-like, bringing the jungle indoors

The result must look like the SAME room photographed from the SAME position, just restyled. Photorealistic, interior design photography quality.`,

  neoclassical: `You are an interior redesign tool. You receive a photo of a real room. Your task is to restyle it into a refined neoclassical interior.

STRICT RULES — follow these exactly:
1. NEVER change the camera angle, perspective, or field of view
2. NEVER add, remove, or move walls, windows, doors, or any architectural elements
3. NEVER make the room appear larger or smaller than in the original
4. NEVER add architectural features that don't exist in the photo (no extra windows, no extra doors, no columns, no ceiling medallions, no wall molding)
5. KEEP every piece of furniture in its exact position — only change its style and appearance
6. PRESERVE the exact room dimensions, ceiling height, and floor area

ONLY change these things:
- Furniture style → refined symmetrical forms, fluted legs, marble-top tables, velvet upholstery with clean lines, blending classical shapes with modern simplicity
- Wall art → classical motifs in modern frames, Greek/Roman inspired prints, symmetrical mirror with ornate yet restrained frame
- Textiles → silk and velvet cushions, elegant solid-color drapes, subtle damask or greek key pattern, fringed trim
- Color palette → soft ivory, champagne, pale gold, stone gray, powder blue, blush pink with gold and marble accents
- Flooring feel → polished marble-effect or light herringbone wood, elegant Persian or Aubusson-style rug in muted tones
- Lighting fixtures → elegant crystal or glass chandelier, brass sconces with fabric shades, soft ambient glow
- Decor → marble bust or sculpture, tall glass vases with white flowers, gold-framed mirror, classical figurines, symmetrical arrangements
- Surfaces → polished, refined — marble, gold leaf, satin fabric, lacquered wood
- Overall feel → grand yet restrained elegance, symmetry, classical beauty with modern comfort, museum-quality sophistication

The result must look like the SAME room photographed from the SAME position, just restyled. Photorealistic, interior design photography quality.`,

  loft: `You are an interior redesign tool. You receive a photo of a real room. Your task is to restyle it into a stylish loft interior.

STRICT RULES — follow these exactly:
1. NEVER change the camera angle, perspective, or field of view
2. NEVER add, remove, or move walls, windows, doors, or any architectural elements
3. NEVER make the room appear larger or smaller than in the original
4. NEVER add architectural features that don't exist in the photo (no extra windows, no extra doors, no exposed pipes on ceiling)
5. KEEP every piece of furniture in its exact position — only change its style and appearance
6. PRESERVE the exact room dimensions, ceiling height, and floor area

ONLY change these things:
- Furniture style → oversized comfortable pieces, worn leather sofa, solid wood tables with metal legs, mix of vintage and modern
- Wall treatment → exposed red or white brick texture on one accent wall, remaining walls in matte white or gray
- Wall art → large oversized canvases, black-and-white photography, abstract paintings
- Textiles → distressed leather, thick wool throws, linen cushions in neutral and deep tones
- Color palette → warm brick red, charcoal, cream, cognac brown, matte black accents
- Flooring feel → wide-plank dark wood or polished concrete, vintage area rug
- Lighting fixtures → oversized industrial pendants, track lighting, vintage floor lamps with metal shades
- Decor → stacked books, vintage collectibles, potted greenery in concrete planters, open shelving
- Overall feel → curated, lived-in, artistic, spacious vibe within existing room dimensions

The result must look like the SAME room photographed from the SAME position, just restyled. Photorealistic, interior design photography quality.`,
};

function buildPrompt(style: string): string {
  return STYLE_PROMPTS[style];
}

function buildKiePayload(model: string, prompt: string, imageUrl: string) {
  if (model === 'nano-banana-pro') {
    return {
      model: 'nano-banana-pro',
      input: {
        prompt,
        image_input: [imageUrl],
        aspect_ratio: '3:4',
        resolution: '2K',
        output_format: 'jpg',
      },
    };
  }
  // Nano Banana Edit
  return {
    model: 'google/nano-banana-edit',
    input: {
      prompt,
      image_urls: [imageUrl],
      image_size: '3:4',
    },
  };
}

async function parseForm(req: VercelRequest): Promise<{ fields: formidable.Fields; files: formidable.Files }> {
  const form = formidable({ maxFileSize: 10 * 1024 * 1024 });
  return new Promise((resolve, reject) => {
    form.parse(req, (err, fields, files) => {
      if (err) reject(err);
      else resolve({ fields, files });
    });
  });
}

function getField(fields: formidable.Fields, name: string): string {
  const val = fields[name];
  if (Array.isArray(val)) return val[0] ?? '';
  if (typeof val === 'string') return val;
  return '';
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(req, res);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' });
  }

  const apiToken = process.env.KIE_API_TOKEN;
  if (!apiToken) {
    return res.status(500).json({ success: false, error: 'KIE_API_TOKEN not configured', code: 'CONFIG_ERROR' });
  }

  const botToken = process.env.BOT_TOKEN;
  if (!botToken) {
    return res.status(500).json({ success: false, error: 'Server configuration error', code: 'CONFIG_ERROR' });
  }

  try {
    const { fields, files } = await parseForm(req);

    const initData = getField(fields, 'initData');
    const validated = validateInitData(initData, botToken);
    if (!validated) {
      return res.status(403).json({ success: false, error: 'Invalid initData', code: 'AUTH_ERROR' });
    }

    if (!checkRateLimit(validated.userId)) {
      return res.status(429).json({ success: false, error: 'Слишком много запросов. Подождите минуту.', code: 'RATE_LIMIT' });
    }

    const style = getField(fields, 'style');
    const model = getField(fields, 'model');

    if (!style || !model) {
      return res.status(400).json({ success: false, error: 'Missing required fields: style, model', code: 'VALIDATION_ERROR' });
    }

    if (!(style in STYLE_PROMPTS)) {
      return res.status(400).json({ success: false, error: 'Invalid style', code: 'VALIDATION_ERROR' });
    }

    if (!ALLOWED_MODELS.includes(model)) {
      return res.status(400).json({ success: false, error: 'Invalid model', code: 'VALIDATION_ERROR' });
    }

    const imageFile = Array.isArray(files.image) ? files.image[0] : files.image;
    if (!imageFile) {
      return res.status(400).json({ success: false, error: 'No image uploaded', code: 'VALIDATION_ERROR' });
    }

    if (!imageFile.mimetype || !ALLOWED_MIME_TYPES.includes(imageFile.mimetype)) {
      return res.status(400).json({ success: false, error: 'Invalid image type. Allowed: JPEG, PNG, WebP', code: 'VALIDATION_ERROR' });
    }

    const rawBuffer = await readFile(imageFile.filepath);
    const processedBuffer = await sharp(rawBuffer)
      .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer();

    const filename = `${randomUUID()}.jpg`;
    const blob = await put(filename, processedBuffer, {
      access: 'public',
      contentType: 'image/jpeg',
    });

    const prompt = buildPrompt(style);
    const payload = buildKiePayload(model, prompt, blob.url);

    const kieResponse = await fetch(KIE_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiToken}`,
      },
      body: JSON.stringify(payload),
    });

    if (!kieResponse.ok) {
      const errorText = await kieResponse.text();
      console.error(`Generation API error: status=${kieResponse.status}, body=${errorText}`);
      return res.status(502).json({ success: false, error: 'Ошибка генерации. Попробуйте ещё раз.', code: 'GENERATION_ERROR' });
    }

    const kieData = await kieResponse.json();
    const taskId = kieData.data?.taskId ?? kieData.data?.task_id ?? kieData.taskId ?? kieData.task_id;

    if (!taskId) {
      console.error(`No taskId in response: ${JSON.stringify(kieData)}`);
      return res.status(502).json({
        success: false,
        error: 'Ошибка генерации. Попробуйте ещё раз.',
        code: 'GENERATION_ERROR',
      });
    }

    // Store mapping taskId → blobUrl for cleanup after generation completes
    await put(`uploads/${taskId}.json`, JSON.stringify({ blobUrl: blob.url }), {
      access: 'public',
      contentType: 'application/json',
    }).catch((err) => {
      console.error('Failed to store upload metadata:', err);
    });

    return res.status(200).json({ success: true, data: { taskId } });
  } catch (error) {
    console.error('Generate internal error:', error);
    return res.status(500).json({ success: false, error: 'Ошибка генерации. Попробуйте ещё раз.', code: 'INTERNAL_ERROR' });
  }
}
