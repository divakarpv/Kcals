/**
 * Indian & Kerala Cuisine Nutritional Database
 *
 * All macros are per 100 g of cooked/prepared food (edible portion) unless
 * the item is naturally eaten by the piece (e.g. Appam, Idli).
 *
 * Sources: IFCT 2017, NIN Hyderabad, Kerala Govt. nutrition tables,
 *          published peer-reviewed studies on South-Indian foods.
 *
 * Columns: calories (kcal), protein (g), carbs (g), fat (g), fiber (g)
 */

const rawIndianFoodsDB = [

  // ═══════════════════════════════════════════════════════════════════
  // KERALA RICE & GRAINS
  // ═══════════════════════════════════════════════════════════════════
  { id: 'kr001', name: 'Matta Rice / Rosematta (cooked)', category: 'Kerala Rice', region: 'Kerala', calories: 122, protein: 2.6, carbs: 25.8, fat: 0.4, fiber: 2.1, unit: '100g', servingSize: 100,
    portions: [{ label: '1 cup (200g)', g: 200 }, { label: 'Small plate (150g)', g: 150 }, { label: 'Large plate (300g)', g: 300 }] },
  { id: 'kr002', name: 'Palakkadan Matta Rice (cooked)', category: 'Kerala Rice', region: 'Kerala', calories: 120, protein: 2.5, carbs: 25.5, fat: 0.4, fiber: 2.3, unit: '100g', servingSize: 100,
    portions: [{ label: '1 cup (200g)', g: 200 }, { label: 'Small plate (150g)', g: 150 }, { label: 'Large plate (300g)', g: 300 }] },
  { id: 'kr003', name: 'Brown Rice Kerala (cooked)', category: 'Kerala Rice', region: 'Kerala', calories: 123, protein: 2.7, carbs: 25.6, fat: 0.9, fiber: 1.8, unit: '100g', servingSize: 100,
    portions: [{ label: '1 cup (200g)', g: 200 }, { label: 'Small bowl (150g)', g: 150 }] },
  { id: 'kr004', name: 'Jeerakasala Rice (cooked) – Biriyani rice', category: 'Kerala Rice', region: 'Kerala', calories: 130, protein: 2.8, carbs: 27.2, fat: 0.5, fiber: 0.8, unit: '100g', servingSize: 100,
    portions: [{ label: '1 cup (200g)', g: 200 }, { label: 'Biriyani plate (350g)', g: 350 }] },
  { id: 'kr005', name: 'Kuthari (Kerala Raw Rice, cooked)', category: 'Kerala Rice', region: 'Kerala', calories: 126, protein: 2.4, carbs: 26.5, fat: 0.3, fiber: 0.6, unit: '100g', servingSize: 100,
    portions: [{ label: '1 cup (200g)', g: 200 }, { label: 'Large plate (300g)', g: 300 }] },
  { id: 'kr006', name: 'Podi Rice / Broken Rice Kanji (cooked)', category: 'Kerala Rice', region: 'Kerala', calories: 65, protein: 1.5, carbs: 13.8, fat: 0.2, fiber: 0.4, unit: '100g', servingSize: 100,
    portions: [{ label: '1 bowl (250ml)', g: 220 }, { label: 'Large bowl (350ml)', g: 320 }] },
  { id: 'kr007', name: 'Rice Kanji (Congee, plain)', category: 'Kerala Rice', region: 'Kerala', calories: 45, protein: 0.9, carbs: 9.5, fat: 0.1, fiber: 0.3, unit: '100ml', servingSize: 100,
    portions: [{ label: '1 glass (200ml)', g: 200 }, { label: 'Large bowl (350ml)', g: 350 }] },
  { id: 'kr008', name: 'Chemba Rice (Red Rice, cooked)', category: 'Kerala Rice', region: 'Kerala', calories: 118, protein: 2.5, carbs: 24.8, fat: 0.5, fiber: 2.0, unit: '100g', servingSize: 100,
    portions: [{ label: '1 cup (200g)', g: 200 }, { label: 'Small plate (150g)', g: 150 }] },
  { id: 'kr009', name: 'Basmati Rice (cooked)', category: 'Kerala Rice', region: 'Kerala', calories: 130, protein: 2.7, carbs: 27.9, fat: 0.3, fiber: 0.4, unit: '100g', servingSize: 100,
    portions: [{ label: '1 cup (200g)', g: 200 }, { label: 'Small bowl (150g)', g: 150 }] },
  { id: 'kr010', name: 'Black Rice / Kavuni Arisi (cooked)', category: 'Kerala Rice', region: 'Kerala', calories: 160, protein: 4.2, carbs: 32.0, fat: 1.1, fiber: 2.2, unit: '100g', servingSize: 100,
    portions: [{ label: '½ cup (100g)', g: 100 }, { label: '1 cup (200g)', g: 200 }] },

  // ═══════════════════════════════════════════════════════════════════
  // KERALA BREAKFAST & BREADS
  // ═══════════════════════════════════════════════════════════════════
  { id: 'kb001', name: 'Puttu (Rice flour, plain)', category: 'Kerala Breakfast', region: 'Kerala', calories: 198, protein: 4.3, carbs: 44.5, fat: 0.5, fiber: 1.2, unit: '100g', servingSize: 150,
    portions: [{ label: '1 small puttu (~100g)', g: 100 }, { label: '1 large puttu (~180g)', g: 180 }, { label: '2 small puttus (~200g)', g: 200 }] },
  { id: 'kb002', name: 'Puttu (Wheat / Godhambu)', category: 'Kerala Breakfast', region: 'Kerala', calories: 180, protein: 5.8, carbs: 36.0, fat: 1.2, fiber: 2.5, unit: '100g', servingSize: 150,
    portions: [{ label: '1 small puttu (~100g)', g: 100 }, { label: '1 large puttu (~180g)', g: 180 }] },
  { id: 'kb003', name: 'Puttu (Ragi / Finger Millet)', category: 'Kerala Breakfast', region: 'Kerala', calories: 175, protein: 5.0, carbs: 36.5, fat: 1.0, fiber: 3.6, unit: '100g', servingSize: 150,
    portions: [{ label: '1 small puttu (~100g)', g: 100 }, { label: '1 large puttu (~180g)', g: 180 }] },
  { id: 'kb004', name: 'Puttu (Corn / Cholam)', category: 'Kerala Breakfast', region: 'Kerala', calories: 185, protein: 4.0, carbs: 40.0, fat: 1.0, fiber: 1.8, unit: '100g', servingSize: 150,
    portions: [{ label: '1 small puttu (~100g)', g: 100 }, { label: '1 large puttu (~180g)', g: 180 }] },
  { id: 'kb005', name: 'Appam (Palappam)', category: 'Kerala Breakfast', region: 'Kerala', calories: 142, protein: 3.5, carbs: 28.0, fat: 1.8, fiber: 0.6, unit: 'piece (70g)', servingSize: 70,
    aliases: ['appam', 'appams', 'palappam', 'vellayappam', 'hopper'],
    portions: [{ label: '1 appam (70g)', g: 70 }, { label: '2 appams (140g)', g: 140 }, { label: '3 appams (210g)', g: 210 }] },
  { id: 'kb006', name: 'Vellappam (Thicker Appam)', category: 'Kerala Breakfast', region: 'Kerala', calories: 155, protein: 3.8, carbs: 30.5, fat: 2.2, fiber: 0.7, unit: 'piece (80g)', servingSize: 80,
    portions: [{ label: '1 piece (80g)', g: 80 }, { label: '2 pieces (160g)', g: 160 }] },
  { id: 'kb007', name: 'Idiyappam (Rice String Hoppers)', category: 'Kerala Breakfast', region: 'Kerala', calories: 175, protein: 3.2, carbs: 38.0, fat: 0.4, fiber: 0.8, unit: '100g', servingSize: 100,
    portions: [{ label: '1 bunch (~80g)', g: 80 }, { label: '2 bunches (~160g)', g: 160 }, { label: '3 bunches (~240g)', g: 240 }] },
  { id: 'kb008', name: 'Idiyappam (Wheat / Gothambu)', category: 'Kerala Breakfast', region: 'Kerala', calories: 165, protein: 5.0, carbs: 32.5, fat: 0.8, fiber: 2.0, unit: '100g', servingSize: 100,
    portions: [{ label: '1 bunch (~80g)', g: 80 }, { label: '2 bunches (~160g)', g: 160 }] },
  { id: 'kb009', name: 'Kerala Parotta (Laccha style)', category: 'Kerala Breakfast', region: 'Kerala', calories: 328, protein: 7.2, carbs: 48.5, fat: 11.8, fiber: 1.6, unit: 'piece (90g)', servingSize: 90,
    portions: [{ label: '1 parotta (90g)', g: 90 }, { label: '2 parottas (180g)', g: 180 }, { label: '3 parottas (270g)', g: 270 }] },
  { id: 'kb010', name: 'Pathiri (Rice Roti)', category: 'Kerala Breakfast', region: 'Kerala', calories: 155, protein: 3.0, carbs: 33.5, fat: 0.5, fiber: 0.5, unit: 'piece (60g)', servingSize: 60,
    portions: [{ label: '1 pathiri (60g)', g: 60 }, { label: '2 pathiris (120g)', g: 120 }, { label: '3 pathiris (180g)', g: 180 }] },
  { id: 'kb011', name: 'Wheat Pathiri (Gothambu Pathiri)', category: 'Kerala Breakfast', region: 'Kerala', calories: 145, protein: 4.5, carbs: 28.0, fat: 2.0, fiber: 2.2, unit: 'piece (60g)', servingSize: 60,
    portions: [{ label: '1 pathiri (60g)', g: 60 }, { label: '2 pathiris (120g)', g: 120 }] },
  { id: 'kb012', name: 'Uppumavu (Suji Upma)', category: 'Kerala Breakfast', region: 'Kerala', calories: 160, protein: 4.0, carbs: 27.5, fat: 4.2, fiber: 1.8, unit: '100g', servingSize: 150,
    portions: [{ label: '1 small bowl (150g)', g: 150 }, { label: '1 large bowl (250g)', g: 250 }] },
  { id: 'kb013', name: 'Gothambu Upma (Wheat Rava Upma)', category: 'Kerala Breakfast', region: 'Kerala', calories: 155, protein: 5.0, carbs: 26.0, fat: 3.5, fiber: 2.5, unit: '100g', servingSize: 150,
    portions: [{ label: '1 small bowl (150g)', g: 150 }, { label: '1 large bowl (250g)', g: 250 }] },
  { id: 'kb014', name: 'Kalappam (Omelette Appam)', category: 'Kerala Breakfast', region: 'Kerala', calories: 185, protein: 6.5, carbs: 24.0, fat: 7.0, fiber: 0.5, unit: 'piece (90g)', servingSize: 90,
    portions: [{ label: '1 piece (90g)', g: 90 }, { label: '2 pieces (180g)', g: 180 }] },
  { id: 'kb015', name: 'Pori Vilayichathu (Puffed Rice mix)', category: 'Kerala Breakfast', region: 'Kerala', calories: 380, protein: 8.5, carbs: 70.0, fat: 8.0, fiber: 1.5, unit: '100g', servingSize: 50,
    portions: [{ label: '1 small cup (50g)', g: 50 }, { label: '1 large cup (100g)', g: 100 }] },

  // ═══════════════════════════════════════════════════════════════════
  // THORANS (Stir-fried vegetables with coconut)
  // ═══════════════════════════════════════════════════════════════════
  { id: 'th001', name: 'Cabbage Thoran', category: 'Thoran', region: 'Kerala', calories: 82, protein: 2.2, carbs: 6.5, fat: 5.0, fiber: 2.8, unit: '100g', servingSize: 80,
    portions: [{ label: 'Side serving (80g)', g: 80 }, { label: 'Main serving (150g)', g: 150 }] },
  { id: 'th002', name: 'Beans Thoran (French Beans)', category: 'Thoran', region: 'Kerala', calories: 78, protein: 2.5, carbs: 7.0, fat: 4.5, fiber: 3.2, unit: '100g', servingSize: 80,
    portions: [{ label: 'Side serving (80g)', g: 80 }, { label: 'Main serving (150g)', g: 150 }] },
  { id: 'th003', name: 'Carrot Thoran', category: 'Thoran', region: 'Kerala', calories: 90, protein: 1.8, carbs: 10.0, fat: 5.0, fiber: 2.5, unit: '100g', servingSize: 80,
    portions: [{ label: 'Side serving (80g)', g: 80 }, { label: 'Main serving (150g)', g: 150 }] },
  { id: 'th004', name: 'Beetroot Thoran', category: 'Thoran', region: 'Kerala', calories: 95, protein: 2.0, carbs: 11.0, fat: 4.8, fiber: 2.8, unit: '100g', servingSize: 80,
    portions: [{ label: 'Side serving (80g)', g: 80 }, { label: 'Main serving (150g)', g: 150 }] },
  { id: 'th005', name: 'Cheera Thoran (Red Spinach / Amaranth)', category: 'Thoran', region: 'Kerala', calories: 68, protein: 2.8, carbs: 5.5, fat: 4.0, fiber: 2.5, unit: '100g', servingSize: 80,
    portions: [{ label: 'Side serving (80g)', g: 80 }, { label: 'Main serving (150g)', g: 150 }] },
  { id: 'th006', name: 'Muringakka Thoran (Drumstick Leaves)', category: 'Thoran', region: 'Kerala', calories: 85, protein: 5.5, carbs: 7.0, fat: 4.0, fiber: 3.5, unit: '100g', servingSize: 80,
    portions: [{ label: 'Side serving (80g)', g: 80 }, { label: 'Main serving (150g)', g: 150 }] },
  { id: 'th007', name: 'Payar Thoran (Long Yard Beans)', category: 'Thoran', region: 'Kerala', calories: 80, protein: 3.5, carbs: 8.0, fat: 4.0, fiber: 3.0, unit: '100g', servingSize: 80,
    portions: [{ label: 'Side serving (80g)', g: 80 }, { label: 'Main serving (150g)', g: 150 }] },
  { id: 'th008', name: 'Vellarikka Thoran (Cucumber)', category: 'Thoran', region: 'Kerala', calories: 65, protein: 1.5, carbs: 5.5, fat: 4.2, fiber: 1.5, unit: '100g', servingSize: 80,
    portions: [{ label: 'Side serving (80g)', g: 80 }, { label: 'Main serving (150g)', g: 150 }] },
  { id: 'th009', name: 'Ethakka Thoran (Raw Banana / Plantain)', category: 'Thoran', region: 'Kerala', calories: 105, protein: 1.5, carbs: 16.0, fat: 4.5, fiber: 2.5, unit: '100g', servingSize: 80,
    portions: [{ label: 'Side serving (80g)', g: 80 }, { label: 'Main serving (150g)', g: 150 }] },
  { id: 'th010', name: 'Chakka Thoran (Raw Jackfruit)', category: 'Thoran', region: 'Kerala', calories: 95, protein: 2.0, carbs: 13.5, fat: 4.5, fiber: 2.0, unit: '100g', servingSize: 80,
    portions: [{ label: 'Side serving (80g)', g: 80 }, { label: 'Main serving (150g)', g: 150 }] },
  { id: 'th011', name: 'Muringakka Thoran (Drumstick Pods)', category: 'Thoran', region: 'Kerala', calories: 75, protein: 2.5, carbs: 8.5, fat: 4.0, fiber: 3.2, unit: '100g', servingSize: 80,
    portions: [{ label: 'Side serving (80g)', g: 80 }, { label: 'Main serving (150g)', g: 150 }] },
  { id: 'th012', name: 'Koorkka Thoran (Chinese Potato)', category: 'Thoran', region: 'Kerala', calories: 110, protein: 2.2, carbs: 15.5, fat: 4.8, fiber: 2.8, unit: '100g', servingSize: 80,
    portions: [{ label: 'Side serving (80g)', g: 80 }, { label: 'Main serving (150g)', g: 150 }] },
  { id: 'th013', name: 'Kumbalanga Thoran (Ash Gourd)', category: 'Thoran', region: 'Kerala', calories: 60, protein: 1.2, carbs: 5.5, fat: 3.8, fiber: 1.5, unit: '100g', servingSize: 80,
    portions: [{ label: 'Side serving (80g)', g: 80 }, { label: 'Main serving (150g)', g: 150 }] },
  { id: 'th014', name: 'Thakkali Thoran (Tomato)', category: 'Thoran', region: 'Kerala', calories: 70, protein: 1.5, carbs: 7.0, fat: 4.0, fiber: 1.8, unit: '100g', servingSize: 80,
    portions: [{ label: 'Side serving (80g)', g: 80 }, { label: 'Main serving (150g)', g: 150 }] },
  { id: 'th015', name: 'Chemmeen (Prawn) Thoran', category: 'Thoran', region: 'Kerala', calories: 142, protein: 18.0, carbs: 5.5, fat: 5.5, fiber: 1.5, unit: '100g', servingSize: 100,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Main serving (150g)', g: 150 }] },
  { id: 'th016', name: 'Kappa (Tapioca) Thoran', category: 'Thoran', region: 'Kerala', calories: 115, protein: 1.8, carbs: 20.5, fat: 3.5, fiber: 2.0, unit: '100g', servingSize: 100,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Main serving (150g)', g: 150 }] },
  { id: 'th017', name: 'Paavakka Thoran (Bitter Gourd)', category: 'Thoran', region: 'Kerala', calories: 65, protein: 2.0, carbs: 5.0, fat: 4.0, fiber: 2.5, unit: '100g', servingSize: 80,
    portions: [{ label: 'Side serving (80g)', g: 80 }, { label: 'Main serving (150g)', g: 150 }] },
  { id: 'th018', name: 'Nendram Thoran (Ripe Plantain)', category: 'Thoran', region: 'Kerala', calories: 125, protein: 1.0, carbs: 22.0, fat: 4.5, fiber: 2.5, unit: '100g', servingSize: 80,
    portions: [{ label: 'Side serving (80g)', g: 80 }, { label: 'Main serving (150g)', g: 150 }] },
  { id: 'th019', name: 'Muringayila Thoran (Moringa Leaf)', category: 'Thoran', region: 'Kerala', calories: 80, protein: 5.5, carbs: 6.5, fat: 3.8, fiber: 3.5, unit: '100g', servingSize: 80,
    portions: [{ label: 'Side serving (80g)', g: 80 }, { label: 'Main serving (150g)', g: 150 }] },
  { id: 'th020', name: 'Aval Thoran (Poha/Flattened Rice)', category: 'Thoran', region: 'Kerala', calories: 185, protein: 3.5, carbs: 32.0, fat: 6.5, fiber: 1.0, unit: '100g', servingSize: 100,
    portions: [{ label: '1 small bowl (100g)', g: 100 }, { label: '1 large bowl (150g)', g: 150 }] },

  // ═══════════════════════════════════════════════════════════════════
  // AVIAL (Coconut-yoghurt vegetable curry)
  // ═══════════════════════════════════════════════════════════════════
  { id: 'av001', name: 'Avial (Traditional Mixed Veg)', category: 'Avial', region: 'Kerala', calories: 112, protein: 2.8, carbs: 10.5, fat: 6.5, fiber: 3.2, unit: '100g', servingSize: 150,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Main serving (150g)', g: 150 }, { label: 'Sadya serving (200g)', g: 200 }] },
  { id: 'av002', name: 'Avial (with Raw Banana dominant)', category: 'Avial', region: 'Kerala', calories: 118, protein: 2.5, carbs: 13.0, fat: 6.5, fiber: 2.8, unit: '100g', servingSize: 150,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Main serving (150g)', g: 150 }] },
  { id: 'av003', name: 'Avial (with Yam dominant / Chena)', category: 'Avial', region: 'Kerala', calories: 125, protein: 2.5, carbs: 14.5, fat: 6.5, fiber: 3.0, unit: '100g', servingSize: 150,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Main serving (150g)', g: 150 }] },
  { id: 'av004', name: 'Avial (Drumstick heavy)', category: 'Avial', region: 'Kerala', calories: 105, protein: 3.0, carbs: 9.5, fat: 6.0, fiber: 3.5, unit: '100g', servingSize: 150,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Main serving (150g)', g: 150 }] },
  { id: 'av005', name: 'Avial (Carrots & Beans heavy)', category: 'Avial', region: 'Kerala', calories: 108, protein: 2.8, carbs: 10.0, fat: 6.2, fiber: 3.5, unit: '100g', servingSize: 150,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Main serving (150g)', g: 150 }] },

  // ═══════════════════════════════════════════════════════════════════
  // CURRIES & GRAVIES (Kerala)
  // ═══════════════════════════════════════════════════════════════════
  { id: 'kc001', name: 'Kerala Fish Curry (Meen Curry, coconut)', category: 'Kerala Curry', region: 'Kerala', calories: 135, protein: 17.5, carbs: 4.0, fat: 6.2, fiber: 1.0, unit: '100g', servingSize: 150,
    portions: [{ label: 'Small portion (100g)', g: 100 }, { label: 'Normal serving (150g)', g: 150 }, { label: 'Large serving (200g)', g: 200 }] },
  { id: 'kc002', name: 'Meen Peera (Fish with grated coconut)', category: 'Kerala Curry', region: 'Kerala', calories: 148, protein: 16.0, carbs: 3.5, fat: 8.0, fiber: 1.5, unit: '100g', servingSize: 100,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Main serving (150g)', g: 150 }] },
  { id: 'kc003', name: 'Meen Moilee (Fish in coconut milk)', category: 'Kerala Curry', region: 'Kerala', calories: 145, protein: 16.5, carbs: 4.5, fat: 7.5, fiber: 0.8, unit: '100g', servingSize: 150,
    portions: [{ label: 'Normal serving (150g)', g: 150 }, { label: 'Large serving (200g)', g: 200 }] },
  { id: 'kc004', name: 'Kerala Prawn Curry (Chemmeen curry)', category: 'Kerala Curry', region: 'Kerala', calories: 162, protein: 19.5, carbs: 6.0, fat: 7.0, fiber: 1.0, unit: '100g', servingSize: 150,
    portions: [{ label: 'Normal serving (150g)', g: 150 }, { label: 'Large serving (200g)', g: 200 }] },
  { id: 'kc005', name: 'Kerala Chicken Curry (Nadan)', category: 'Kerala Curry', region: 'Kerala', calories: 178, protein: 21.5, carbs: 5.0, fat: 8.5, fiber: 1.2, unit: '100g', servingSize: 150,
    portions: [{ label: 'Normal serving (150g)', g: 150 }, { label: 'Large serving (200g)', g: 200 }] },
  { id: 'kc006', name: 'Beef Curry (Nadan Beef)', category: 'Kerala Curry', region: 'Kerala', calories: 195, protein: 22.0, carbs: 4.5, fat: 10.5, fiber: 1.0, unit: '100g', servingSize: 150,
    portions: [{ label: 'Normal serving (150g)', g: 150 }, { label: 'Large serving (200g)', g: 200 }] },
  { id: 'kc007', name: 'Beef Fry / Erachi Olathiyathu', category: 'Kerala Curry', region: 'Kerala', calories: 265, protein: 28.5, carbs: 4.5, fat: 15.0, fiber: 1.0, unit: '100g', servingSize: 100,
    portions: [{ label: 'Side serving (80g)', g: 80 }, { label: 'Normal serving (120g)', g: 120 }] },
  { id: 'kc008', name: 'Mutton Stew (Ishtew)', category: 'Kerala Curry', region: 'Kerala', calories: 172, protein: 18.0, carbs: 7.0, fat: 8.5, fiber: 1.5, unit: '100g', servingSize: 150,
    portions: [{ label: 'Normal serving (150g)', g: 150 }, { label: 'Large serving (200g)', g: 200 }] },
  { id: 'kc009', name: 'Vegetable Stew (Ishtew)', category: 'Kerala Curry', region: 'Kerala', calories: 95, protein: 2.5, carbs: 9.0, fat: 6.0, fiber: 2.5, unit: '100g', servingSize: 150,
    portions: [{ label: 'Normal serving (150g)', g: 150 }, { label: 'Large serving (200g)', g: 200 }] },
  { id: 'kc010', name: 'Karimeen Pollichathu (Pearl Spot)', category: 'Kerala Curry', region: 'Kerala', calories: 192, protein: 24.0, carbs: 4.5, fat: 9.5, fiber: 1.5, unit: '100g', servingSize: 150,
    portions: [{ label: 'Half fish (~150g)', g: 150 }, { label: 'Full fish (~280g)', g: 280 }] },
  { id: 'kc011', name: 'Duck Curry (Tharavu Curry)', category: 'Kerala Curry', region: 'Kerala', calories: 210, protein: 20.5, carbs: 5.5, fat: 12.5, fiber: 1.0, unit: '100g', servingSize: 150,
    portions: [{ label: 'Normal serving (150g)', g: 150 }, { label: 'Large serving (200g)', g: 200 }] },
  { id: 'kc012', name: 'Parippu Curry (Moong Dal with coconut)', category: 'Kerala Curry', region: 'Kerala', calories: 120, protein: 7.0, carbs: 17.0, fat: 3.5, fiber: 4.5, unit: '100g', servingSize: 150,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Normal serving (150g)', g: 150 }, { label: 'Large bowl (200g)', g: 200 }] },
  { id: 'kc013', name: 'Cherupayar Curry (Whole Moong)', category: 'Kerala Curry', region: 'Kerala', calories: 115, protein: 7.5, carbs: 16.5, fat: 2.5, fiber: 5.0, unit: '100g', servingSize: 150,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Normal serving (150g)', g: 150 }] },
  { id: 'kc014', name: 'Kadala Curry (Black Chickpea)', category: 'Kerala Curry', region: 'Kerala', calories: 145, protein: 7.5, carbs: 22.0, fat: 4.0, fiber: 7.0, unit: '100g', servingSize: 150,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Normal serving (150g)', g: 150 }, { label: 'Large bowl (200g)', g: 200 }] },
  { id: 'kc015', name: 'Vanpayar Curry (Red Cowpea)', category: 'Kerala Curry', region: 'Kerala', calories: 130, protein: 8.0, carbs: 20.0, fat: 2.5, fiber: 6.5, unit: '100g', servingSize: 150,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Normal serving (150g)', g: 150 }] },
  { id: 'kc016', name: 'Netholi (Anchovies) Fry', category: 'Kerala Curry', region: 'Kerala', calories: 185, protein: 24.5, carbs: 8.0, fat: 6.5, fiber: 0.5, unit: '100g', servingSize: 100,
    portions: [{ label: 'Small serving (80g)', g: 80 }, { label: 'Normal serving (120g)', g: 120 }] },
  { id: 'kc017', name: 'Muringakka Meen Curry (Drumstick Fish)', category: 'Kerala Curry', region: 'Kerala', calories: 130, protein: 15.0, carbs: 5.5, fat: 6.0, fiber: 2.0, unit: '100g', servingSize: 150,
    portions: [{ label: 'Normal serving (150g)', g: 150 }, { label: 'Large serving (200g)', g: 200 }] },
  { id: 'kc018', name: 'Konju (Prawn) Theeyal', category: 'Kerala Curry', region: 'Kerala', calories: 145, protein: 15.5, carbs: 8.5, fat: 7.0, fiber: 2.5, unit: '100g', servingSize: 150,
    portions: [{ label: 'Normal serving (150g)', g: 150 }, { label: 'Large serving (200g)', g: 200 }] },
  { id: 'kc019', name: 'Pavakka (Bitter Gourd) Curry', category: 'Kerala Curry', region: 'Kerala', calories: 72, protein: 1.5, carbs: 7.5, fat: 4.0, fiber: 2.5, unit: '100g', servingSize: 100,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Normal serving (150g)', g: 150 }] },
  { id: 'kc020', name: 'Injicurry / Inji Puli (Ginger Tamarind)', category: 'Kerala Curry', region: 'Kerala', calories: 95, protein: 1.0, carbs: 20.0, fat: 2.0, fiber: 1.5, unit: '100g', servingSize: 30,
    portions: [{ label: '1 tbsp (20g)', g: 20 }, { label: '2 tbsp (40g)', g: 40 }] },
  { id: 'kc021', name: 'Kerala Egg Curry (Mutta Curry)', category: 'Kerala Curry', region: 'Kerala', calories: 138, protein: 7.4, carbs: 5.2, fat: 9.8, fiber: 1.1, unit: '100g', servingSize: 150,
    aliases: ['egg curry', 'mutta curry', 'nadan mutta curry', 'kerala egg curry', 'boiled egg curry'],
    portions: [{ label: '1 ladle (60g)', g: 60 }, { label: '½ cup (75g)', g: 75 }, { label: '1 cup / 1 egg + gravy (150g)', g: 150 }, { label: 'Large bowl (225g)', g: 225 }] },
  { id: 'kc022', name: 'Kerala Egg Roast (Mutta Roast)', category: 'Kerala Curry', region: 'Kerala', calories: 168, protein: 8.2, carbs: 6.8, fat: 11.8, fiber: 1.4, unit: '100g', servingSize: 120,
    aliases: ['egg roast', 'mutta roast', 'nadan mutta roast'],
    portions: [{ label: '1 egg roast (120g)', g: 120 }, { label: '2 egg roast (240g)', g: 240 }] },

  // ═══════════════════════════════════════════════════════════════════
  // OLAN, ERISSERY & PULISSERY (Sadya staples)
  // ═══════════════════════════════════════════════════════════════════
  { id: 'ksd001', name: 'Olan (Ash Gourd & Cowpea in coconut milk)', category: 'Sadya', region: 'Kerala', calories: 85, protein: 2.0, carbs: 7.5, fat: 5.5, fiber: 2.0, unit: '100g', servingSize: 100,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Normal serving (150g)', g: 150 }] },
  { id: 'ksd002', name: 'Erissery (Pumpkin & Lentil)', category: 'Sadya', region: 'Kerala', calories: 125, protein: 3.5, carbs: 12.0, fat: 7.5, fiber: 3.0, unit: '100g', servingSize: 100,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Normal serving (150g)', g: 150 }] },
  { id: 'ksd003', name: 'Erissery (Yam & Black Eyed Peas)', category: 'Sadya', region: 'Kerala', calories: 130, protein: 4.0, carbs: 16.0, fat: 6.5, fiber: 4.0, unit: '100g', servingSize: 100,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Normal serving (150g)', g: 150 }] },
  { id: 'ksd004', name: 'Pulissery (Yoghurt curry – Moru Curry)', category: 'Sadya', region: 'Kerala', calories: 65, protein: 2.5, carbs: 6.0, fat: 3.5, fiber: 1.0, unit: '100g', servingSize: 100,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Normal serving (150g)', g: 150 }] },
  { id: 'ksd005', name: 'Mango Pulissery', category: 'Sadya', region: 'Kerala', calories: 78, protein: 2.0, carbs: 10.0, fat: 3.5, fiber: 1.0, unit: '100g', servingSize: 100,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Normal serving (150g)', g: 150 }] },
  { id: 'ksd006', name: 'Pachadi (Pineapple)', category: 'Sadya', region: 'Kerala', calories: 90, protein: 1.5, carbs: 12.0, fat: 4.5, fiber: 1.0, unit: '100g', servingSize: 60,
    portions: [{ label: 'Small serve (60g)', g: 60 }, { label: 'Normal serve (100g)', g: 100 }] },
  { id: 'ksd007', name: 'Pachadi (Beetroot)', category: 'Sadya', region: 'Kerala', calories: 85, protein: 1.5, carbs: 10.0, fat: 4.5, fiber: 1.5, unit: '100g', servingSize: 60,
    portions: [{ label: 'Small serve (60g)', g: 60 }, { label: 'Normal serve (100g)', g: 100 }] },
  { id: 'ksd008', name: 'Kichadi (Vellarikka / Cucumber)', category: 'Sadya', region: 'Kerala', calories: 72, protein: 1.5, carbs: 6.5, fat: 4.5, fiber: 1.0, unit: '100g', servingSize: 60,
    portions: [{ label: 'Small serve (60g)', g: 60 }, { label: 'Normal serve (100g)', g: 100 }] },
  { id: 'ksd009', name: 'Naranga Achaar (Lemon Pickle)', category: 'Sadya', region: 'Kerala', calories: 90, protein: 1.0, carbs: 15.0, fat: 3.5, fiber: 2.0, unit: '100g', servingSize: 15,
    portions: [{ label: '1 tsp (10g)', g: 10 }, { label: '1 tbsp (20g)', g: 20 }] },
  { id: 'ksd010', name: 'Manga Achaar (Mango Pickle)', category: 'Sadya', region: 'Kerala', calories: 95, protein: 0.8, carbs: 12.5, fat: 4.5, fiber: 1.5, unit: '100g', servingSize: 15,
    portions: [{ label: '1 tsp (10g)', g: 10 }, { label: '1 tbsp (20g)', g: 20 }] },
  { id: 'ksd011', name: 'Pappadam (Fried)', category: 'Sadya', region: 'Kerala', calories: 420, protein: 15.0, carbs: 55.0, fat: 16.0, fiber: 5.5, unit: '100g', servingSize: 10,
    portions: [{ label: '1 pappadam (10g)', g: 10 }, { label: '2 pappadams (20g)', g: 20 }] },
  { id: 'ksd012', name: 'Pappadam (Roasted)', category: 'Sadya', region: 'Kerala', calories: 350, protein: 16.0, carbs: 56.0, fat: 7.5, fiber: 6.0, unit: '100g', servingSize: 10,
    portions: [{ label: '1 pappadam (10g)', g: 10 }, { label: '2 pappadams (20g)', g: 20 }] },
  { id: 'ksd013', name: 'Upperi (Plantain Chips, sadya style)', category: 'Sadya', region: 'Kerala', calories: 540, protein: 2.5, carbs: 60.0, fat: 32.0, fiber: 4.5, unit: '100g', servingSize: 20,
    portions: [{ label: 'Small serve (20g)', g: 20 }, { label: 'Normal serve (40g)', g: 40 }] },
  { id: 'ksd014', name: 'Sambar (Kerala Sadya style)', category: 'Sadya', region: 'Kerala', calories: 65, protein: 3.2, carbs: 9.0, fat: 1.8, fiber: 2.8, unit: '100g', servingSize: 150,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Normal serving (150g)', g: 150 }, { label: 'Large bowl (250g)', g: 250 }] },

  // ═══════════════════════════════════════════════════════════════════
  // PAYASAM & DESSERTS (Kerala)
  // ═══════════════════════════════════════════════════════════════════
  { id: 'kp001', name: 'Ada Pradhaman (Rice Ada in coconut milk)', category: 'Kerala Sweets', region: 'Kerala', calories: 198, protein: 3.2, carbs: 35.0, fat: 6.5, fiber: 0.5, unit: '100g', servingSize: 100,
    portions: [{ label: '½ cup (100g)', g: 100 }, { label: '1 cup (200g)', g: 200 }] },
  { id: 'kp002', name: 'Palada Payasam (Milk Ada)', category: 'Kerala Sweets', region: 'Kerala', calories: 162, protein: 4.5, carbs: 28.5, fat: 4.5, fiber: 0.3, unit: '100g', servingSize: 100,
    portions: [{ label: '½ cup (100g)', g: 100 }, { label: '1 cup (200g)', g: 200 }] },
  { id: 'kp003', name: 'Semiya (Vermicelli) Payasam', category: 'Kerala Sweets', region: 'Kerala', calories: 175, protein: 4.0, carbs: 32.0, fat: 4.8, fiber: 0.5, unit: '100g', servingSize: 100,
    portions: [{ label: '½ cup (100g)', g: 100 }, { label: '1 cup (200g)', g: 200 }] },
  { id: 'kp004', name: 'Cherupayar Payasam (Moong Dal)', category: 'Kerala Sweets', region: 'Kerala', calories: 180, protein: 5.5, carbs: 32.0, fat: 4.5, fiber: 2.5, unit: '100g', servingSize: 100,
    portions: [{ label: '½ cup (100g)', g: 100 }, { label: '1 cup (200g)', g: 200 }] },
  { id: 'kp005', name: 'Gothambu Payasam (Wheat)', category: 'Kerala Sweets', region: 'Kerala', calories: 190, protein: 4.5, carbs: 35.5, fat: 5.0, fiber: 1.5, unit: '100g', servingSize: 100,
    portions: [{ label: '½ cup (100g)', g: 100 }, { label: '1 cup (200g)', g: 200 }] },
  { id: 'kp006', name: 'Unniyappam', category: 'Kerala Sweets', region: 'Kerala', calories: 82, protein: 1.4, carbs: 14.2, fat: 2.5, fiber: 0.5, unit: 'piece (30g)', servingSize: 30,
    portions: [{ label: '1 piece (30g)', g: 30 }, { label: '3 pieces (90g)', g: 90 }, { label: '5 pieces (150g)', g: 150 }] },
  { id: 'kp007', name: 'Pazham Pori (Ethakka Appam / Banana Fritter)', category: 'Kerala Sweets', region: 'Kerala', calories: 185, protein: 2.5, carbs: 30.5, fat: 7.0, fiber: 1.5, unit: 'piece (60g)', servingSize: 60,
    aliases: ['pazham pori', 'pazhampori', 'ethakka appam', 'banana fritter'],
    portions: [{ label: '1 piece (60g)', g: 60 }, { label: '2 pieces (120g)', g: 120 }] },
  { id: 'kp008', name: 'Kerala Halwa (Wheat/Gothambu)', category: 'Kerala Sweets', region: 'Kerala', calories: 310, protein: 1.5, carbs: 60.0, fat: 8.5, fiber: 0.5, unit: '100g', servingSize: 50,
    portions: [{ label: '1 small piece (50g)', g: 50 }, { label: '2 pieces (100g)', g: 100 }] },
  { id: 'kp009', name: 'Halwa (Black/Karutha Halwa)', category: 'Kerala Sweets', region: 'Kerala', calories: 335, protein: 1.0, carbs: 65.0, fat: 9.0, fiber: 0.3, unit: '100g', servingSize: 50,
    portions: [{ label: '1 small piece (50g)', g: 50 }, { label: '2 pieces (100g)', g: 100 }] },

  // ═══════════════════════════════════════════════════════════════════
  // KAPPA & TUBERS
  // ═══════════════════════════════════════════════════════════════════
  { id: 'kt001', name: 'Kappa (Boiled Tapioca)', category: 'Kappa & Tubers', region: 'Kerala', calories: 160, protein: 1.4, carbs: 38.5, fat: 0.3, fiber: 1.8, unit: '100g', servingSize: 150,
    portions: [{ label: '1 small plate (150g)', g: 150 }, { label: '1 large plate (250g)', g: 250 }] },
  { id: 'kt002', name: 'Kappa & Fish Curry (Kappa Meen)', category: 'Kappa & Tubers', region: 'Kerala', calories: 172, protein: 10.0, carbs: 22.0, fat: 5.5, fiber: 2.0, unit: '100g', servingSize: 200,
    portions: [{ label: 'Normal serving (200g)', g: 200 }, { label: 'Large serving (300g)', g: 300 }] },
  { id: 'kt003', name: 'Kappa Biriyani', category: 'Kappa & Tubers', region: 'Kerala', calories: 220, protein: 12.0, carbs: 28.5, fat: 7.5, fiber: 2.5, unit: '100g', servingSize: 250,
    portions: [{ label: 'Normal plate (250g)', g: 250 }, { label: 'Large plate (350g)', g: 350 }] },
  { id: 'kt004', name: 'Chena (Yam) Fry', category: 'Kappa & Tubers', region: 'Kerala', calories: 172, protein: 2.0, carbs: 25.0, fat: 7.0, fiber: 3.5, unit: '100g', servingSize: 100,
    portions: [{ label: 'Side serving (80g)', g: 80 }, { label: 'Normal serving (120g)', g: 120 }] },
  { id: 'kt005', name: 'Chena (Yam) Curry', category: 'Kappa & Tubers', region: 'Kerala', calories: 142, protein: 2.5, carbs: 22.0, fat: 5.5, fiber: 4.0, unit: '100g', servingSize: 150,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Normal serving (150g)', g: 150 }] },
  { id: 'kt006', name: 'Koorkka (Chinese Potato) Fry', category: 'Kappa & Tubers', region: 'Kerala', calories: 165, protein: 2.5, carbs: 22.0, fat: 7.5, fiber: 3.5, unit: '100g', servingSize: 100,
    portions: [{ label: 'Side serving (80g)', g: 80 }, { label: 'Normal serving (120g)', g: 120 }] },

  // ═══════════════════════════════════════════════════════════════════
  // BIRIYANI (Kerala)
  // ═══════════════════════════════════════════════════════════════════
  { id: 'bk001', name: 'Malabar Chicken Biriyani', category: 'Biriyani', region: 'Kerala', calories: 285, protein: 14.5, carbs: 38.5, fat: 9.5, fiber: 1.5, unit: '100g', servingSize: 300,
    portions: [{ label: 'Half plate (200g)', g: 200 }, { label: 'Full plate (350g)', g: 350 }, { label: 'Large plate (450g)', g: 450 }] },
  { id: 'bk002', name: 'Kozhikode Chicken Biriyani', category: 'Biriyani', region: 'Kerala', calories: 302, protein: 17.5, carbs: 36.0, fat: 10.0, fiber: 1.2, unit: '100g', servingSize: 300,
    portions: [{ label: 'Half plate (200g)', g: 200 }, { label: 'Full plate (350g)', g: 350 }, { label: 'Large plate (450g)', g: 450 }] },
  { id: 'bk003', name: 'Thalassery Chicken Biriyani', category: 'Biriyani', region: 'Kerala', calories: 295, protein: 15.5, carbs: 37.0, fat: 10.5, fiber: 1.5, unit: '100g', servingSize: 300,
    portions: [{ label: 'Half plate (200g)', g: 200 }, { label: 'Full plate (350g)', g: 350 }] },
  { id: 'bk004', name: 'Mutton Biriyani (Kerala)', category: 'Biriyani', region: 'Kerala', calories: 318, protein: 20.0, carbs: 34.0, fat: 11.5, fiber: 1.5, unit: '100g', servingSize: 300,
    portions: [{ label: 'Half plate (200g)', g: 200 }, { label: 'Full plate (350g)', g: 350 }] },
  { id: 'bk005', name: 'Beef Biriyani (Kerala)', category: 'Biriyani', region: 'Kerala', calories: 310, protein: 18.5, carbs: 35.0, fat: 11.0, fiber: 1.5, unit: '100g', servingSize: 300,
    portions: [{ label: 'Half plate (200g)', g: 200 }, { label: 'Full plate (350g)', g: 350 }] },
  { id: 'bk006', name: 'Prawn Biriyani (Kerala)', category: 'Biriyani', region: 'Kerala', calories: 278, protein: 16.5, carbs: 36.5, fat: 8.5, fiber: 1.5, unit: '100g', servingSize: 300,
    portions: [{ label: 'Half plate (200g)', g: 200 }, { label: 'Full plate (350g)', g: 350 }] },

  // ═══════════════════════════════════════════════════════════════════
  // SNACKS (Kerala)
  // ═══════════════════════════════════════════════════════════════════
  { id: 'ks001', name: 'Kerala Banana Chips (Upperi)', category: 'Kerala Snacks', region: 'Kerala', calories: 540, protein: 2.5, carbs: 60.0, fat: 32.0, fiber: 4.5, unit: '100g', servingSize: 30,
    portions: [{ label: 'Small handful (30g)', g: 30 }, { label: 'Large handful (60g)', g: 60 }] },
  { id: 'ks002', name: 'Chakka (Jackfruit) Chips', category: 'Kerala Snacks', region: 'Kerala', calories: 490, protein: 3.0, carbs: 65.0, fat: 24.0, fiber: 5.0, unit: '100g', servingSize: 30,
    portions: [{ label: 'Small handful (30g)', g: 30 }, { label: 'Large handful (60g)', g: 60 }] },
  { id: 'ks003', name: 'Murukku (Kerala style)', category: 'Kerala Snacks', region: 'Kerala', calories: 455, protein: 8.0, carbs: 58.0, fat: 21.5, fiber: 2.5, unit: '100g', servingSize: 30,
    portions: [{ label: 'Small serve (30g)', g: 30 }, { label: 'Normal serve (60g)', g: 60 }] },
  { id: 'ks004', name: 'Achappam (Rosette Cookies)', category: 'Kerala Snacks', region: 'Kerala', calories: 445, protein: 6.5, carbs: 55.0, fat: 22.0, fiber: 1.0, unit: '100g', servingSize: 30,
    portions: [{ label: '2-3 pieces (30g)', g: 30 }, { label: '5-6 pieces (60g)', g: 60 }] },
  { id: 'ks005', name: 'Mixture (Kerala)', category: 'Kerala Snacks', region: 'Kerala', calories: 480, protein: 9.5, carbs: 55.0, fat: 25.0, fiber: 3.0, unit: '100g', servingSize: 30,
    portions: [{ label: 'Small serve (30g)', g: 30 }, { label: 'Normal serve (60g)', g: 60 }] },
  { id: 'ks006', name: 'Kozhukatta (Rice Dumplings, steamed)', category: 'Kerala Snacks', region: 'Kerala', calories: 165, protein: 2.5, carbs: 36.0, fat: 1.0, fiber: 0.8, unit: 'piece (60g)', servingSize: 60,
    portions: [{ label: '1 piece (60g)', g: 60 }, { label: '2 pieces (120g)', g: 120 }] },
  { id: 'ks007', name: 'Ela Ada (Steamed Rice Cake in banana leaf)', category: 'Kerala Snacks', region: 'Kerala', calories: 160, protein: 2.0, carbs: 35.0, fat: 1.5, fiber: 1.2, unit: 'piece (70g)', servingSize: 70,
    portions: [{ label: '1 piece (70g)', g: 70 }, { label: '2 pieces (140g)', g: 140 }] },
  { id: 'ks008', name: 'Sukhiyan (Moong Dal Sweet Ball)', category: 'Kerala Snacks', region: 'Kerala', calories: 220, protein: 6.0, carbs: 32.0, fat: 7.5, fiber: 3.0, unit: 'piece (50g)', servingSize: 50,
    portions: [{ label: '1 piece (50g)', g: 50 }, { label: '2 pieces (100g)', g: 100 }] },
  { id: 'ks009', name: 'Ethakka Appam (Pazham Pori / Banana Fritter)', category: 'Kerala Snacks', region: 'Kerala', calories: 185, protein: 2.5, carbs: 30.5, fat: 7.0, fiber: 1.5, unit: 'piece (60g)', servingSize: 60,
    aliases: ['ethakka appam', 'pazham pori', 'pazhampori', 'banana fritter'],
    portions: [{ label: '1 piece (60g)', g: 60 }, { label: '2 pieces (120g)', g: 120 }] },
  { id: 'ks010', name: 'Vattayappam (Rice & Coconut Steamed Cake)', category: 'Kerala Snacks', region: 'Kerala', calories: 180, protein: 3.5, carbs: 36.0, fat: 3.0, fiber: 1.0, unit: '100g', servingSize: 80,
    portions: [{ label: '1 slice (80g)', g: 80 }, { label: '2 slices (160g)', g: 160 }] },
  { id: 'ks011', name: 'Pori (Puffed Rice)', category: 'Kerala Snacks', region: 'Kerala', calories: 402, protein: 7.5, carbs: 85.0, fat: 2.0, fiber: 1.5, unit: '100g', servingSize: 30,
    portions: [{ label: 'Small cup (30g)', g: 30 }, { label: 'Large cup (60g)', g: 60 }] },

  // ═══════════════════════════════════════════════════════════════════
  // BEVERAGES (Kerala)
  // ═══════════════════════════════════════════════════════════════════
  { id: 'kbev001', name: 'Coconut Water (Tender Coconut)', category: 'Beverages', region: 'Kerala', calories: 19, protein: 0.7, carbs: 3.7, fat: 0.2, fiber: 1.1, unit: '100ml', servingSize: 240,
    portions: [{ label: '1 small coconut (~240ml)', g: 240 }, { label: '1 large coconut (~350ml)', g: 350 }] },
  { id: 'kbev002', name: 'Filter Coffee with full-cream milk (Kerala style)', category: 'Beverages', region: 'Kerala', calories: 78, protein: 3.2, carbs: 9.5, fat: 3.2, fiber: 0.0, unit: '100ml', servingSize: 150,
    portions: [{ label: '1 small cup (100ml)', g: 100 }, { label: '1 large cup (180ml)', g: 180 }] },
  { id: 'kbev003', name: 'Sulaimani (Black Tea with lemon, Malabar style)', category: 'Beverages', region: 'Kerala', calories: 15, protein: 0.3, carbs: 3.5, fat: 0.0, fiber: 0.0, unit: '100ml', servingSize: 150,
    portions: [{ label: '1 glass (150ml)', g: 150 }] },
  { id: 'kbev004', name: 'Chabady (Milk Tea, Kerala style)', category: 'Beverages', region: 'Kerala', calories: 55, protein: 2.0, carbs: 7.5, fat: 2.0, fiber: 0.0, unit: '100ml', servingSize: 150,
    portions: [{ label: '1 glass (150ml)', g: 150 }] },
  { id: 'kbev005', name: 'Moru (Buttermilk, Kerala spiced)', category: 'Beverages', region: 'Kerala', calories: 32, protein: 1.8, carbs: 3.5, fat: 1.0, fiber: 0.0, unit: '100ml', servingSize: 200,
    portions: [{ label: '1 glass (200ml)', g: 200 }, { label: '1 large glass (300ml)', g: 300 }] },

  // ═══════════════════════════════════════════════════════════════════
  // CHUTNEYS & CONDIMENTS (Kerala)
  // ═══════════════════════════════════════════════════════════════════
  { id: 'kch001', name: 'Coconut Chutney (Thenga Chutney)', category: 'Chutneys', region: 'Kerala', calories: 165, protein: 2.5, carbs: 7.5, fat: 14.5, fiber: 4.5, unit: '100g', servingSize: 30,
    portions: [{ label: '1 tbsp (20g)', g: 20 }, { label: '2 tbsp (40g)', g: 40 }] },
  { id: 'kch002', name: 'Tomato Chutney', category: 'Chutneys', region: 'Kerala', calories: 65, protein: 1.5, carbs: 10.0, fat: 2.5, fiber: 1.5, unit: '100g', servingSize: 30,
    portions: [{ label: '1 tbsp (20g)', g: 20 }, { label: '2 tbsp (40g)', g: 40 }] },
  { id: 'kch003', name: 'Cherupayar (Moong) Chutney', category: 'Chutneys', region: 'Kerala', calories: 95, protein: 5.0, carbs: 10.0, fat: 4.0, fiber: 3.0, unit: '100g', servingSize: 30,
    portions: [{ label: '1 tbsp (20g)', g: 20 }, { label: '2 tbsp (40g)', g: 40 }] },

  // ═══════════════════════════════════════════════════════════════════
  // SOUTH INDIAN
  // ═══════════════════════════════════════════════════════════════════
  { id: 's001', name: 'Idli (steamed)', category: 'South Indian', region: 'South India', calories: 58, protein: 2.1, carbs: 11.2, fat: 0.4, fiber: 0.5, unit: 'piece (40g)', servingSize: 40,
    portions: [{ label: '1 idli (40g)', g: 40 }, { label: '2 idlis (80g)', g: 80 }, { label: '4 idlis (160g)', g: 160 }] },
  { id: 's002', name: 'Plain Dosa', category: 'South Indian', region: 'South India', calories: 133, protein: 3.5, carbs: 25.0, fat: 2.5, fiber: 1.0, unit: 'piece (80g)', servingSize: 80,
    portions: [{ label: '1 dosa (80g)', g: 80 }, { label: '2 dosas (160g)', g: 160 }] },
  { id: 's003', name: 'Masala Dosa', category: 'South Indian', region: 'South India', calories: 268, protein: 6.5, carbs: 42.0, fat: 8.5, fiber: 2.0, unit: 'piece (150g)', servingSize: 150,
    portions: [{ label: '1 masala dosa (150g)', g: 150 }] },
  { id: 's004', name: 'Uttapam', category: 'South Indian', region: 'South India', calories: 198, protein: 5.5, carbs: 35.0, fat: 4.5, fiber: 2.5, unit: 'piece (120g)', servingSize: 120,
    portions: [{ label: '1 uttapam (120g)', g: 120 }, { label: '2 uttapams (240g)', g: 240 }] },
  { id: 's005', name: 'Medu Vada', category: 'South Indian', region: 'South India', calories: 192, protein: 6.5, carbs: 22.0, fat: 9.5, fiber: 2.5, unit: 'piece (50g)', servingSize: 50,
    portions: [{ label: '1 vada (50g)', g: 50 }, { label: '2 vadas (100g)', g: 100 }] },
  { id: 's006', name: 'Rasam', category: 'South Indian', region: 'South India', calories: 35, protein: 1.5, carbs: 6.0, fat: 0.8, fiber: 1.0, unit: '100ml', servingSize: 150,
    portions: [{ label: '1 small cup (150ml)', g: 150 }, { label: '1 large cup (250ml)', g: 250 }] },
  { id: 's007', name: 'Sambar (South Indian)', category: 'South Indian', region: 'South India', calories: 68, protein: 3.5, carbs: 9.5, fat: 1.8, fiber: 2.8, unit: '100g', servingSize: 150,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Normal serving (150g)', g: 150 }, { label: 'Large bowl (250g)', g: 250 }] },

  // ═══════════════════════════════════════════════════════════════════
  // NORTH INDIAN
  // ═══════════════════════════════════════════════════════════════════
  { id: 'n001', name: 'Dal Makhani', category: 'North Indian', region: 'North India', calories: 165, protein: 8.5, carbs: 18.5, fat: 7.0, fiber: 4.5, unit: '100g', servingSize: 150,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Normal serving (150g)', g: 150 }, { label: 'Large bowl (250g)', g: 250 }] },
  { id: 'n002', name: 'Butter Chicken (Murgh Makhani)', category: 'North Indian', region: 'North India', calories: 190, protein: 18.0, carbs: 7.5, fat: 10.5, fiber: 1.5, unit: '100g', servingSize: 150,
    portions: [{ label: 'Normal serving (150g)', g: 150 }, { label: 'Large serving (200g)', g: 200 }] },
  { id: 'n003', name: 'Palak Paneer', category: 'North Indian', region: 'North India', calories: 195, protein: 10.5, carbs: 8.5, fat: 14.0, fiber: 3.0, unit: '100g', servingSize: 150,
    portions: [{ label: 'Normal serving (150g)', g: 150 }, { label: 'Large serving (200g)', g: 200 }] },
  { id: 'n004', name: 'Paneer Butter Masala', category: 'North Indian', region: 'North India', calories: 215, protein: 10.5, carbs: 9.5, fat: 16.0, fiber: 2.0, unit: '100g', servingSize: 150,
    portions: [{ label: 'Normal serving (150g)', g: 150 }, { label: 'Large serving (200g)', g: 200 }] },
  { id: 'n005', name: 'Chana Masala', category: 'North Indian', region: 'North India', calories: 165, protein: 8.5, carbs: 24.0, fat: 5.0, fiber: 7.5, unit: '100g', servingSize: 150,
    portions: [{ label: 'Normal serving (150g)', g: 150 }, { label: 'Large bowl (250g)', g: 250 }] },
  { id: 'n006', name: 'Rajma Masala', category: 'North Indian', region: 'North India', calories: 170, protein: 9.5, carbs: 25.0, fat: 3.5, fiber: 8.0, unit: '100g', servingSize: 150,
    portions: [{ label: 'Normal serving (150g)', g: 150 }, { label: 'Large bowl (250g)', g: 250 }] },
  { id: 'n007', name: 'Wheat Roti / Phulka', category: 'North Indian', region: 'North India', calories: 120, protein: 3.5, carbs: 22.0, fat: 2.5, fiber: 2.5, unit: 'piece (40g)', servingSize: 40,
    portions: [{ label: '1 roti (40g)', g: 40 }, { label: '2 rotis (80g)', g: 80 }, { label: '3 rotis (120g)', g: 120 }] },
  { id: 'n008', name: 'Naan', category: 'North Indian', region: 'North India', calories: 262, protein: 8.0, carbs: 45.0, fat: 5.5, fiber: 1.5, unit: 'piece (90g)', servingSize: 90,
    portions: [{ label: '1 naan (90g)', g: 90 }, { label: '2 naans (180g)', g: 180 }] },
  { id: 'n009', name: 'Aloo Paratha', category: 'North Indian', region: 'North India', calories: 288, protein: 6.5, carbs: 42.0, fat: 11.0, fiber: 3.0, unit: 'piece (100g)', servingSize: 100,
    portions: [{ label: '1 paratha (100g)', g: 100 }, { label: '2 parathas (200g)', g: 200 }] },
  { id: 'n010', name: 'Chicken Biryani (North Indian)', category: 'North Indian', region: 'North India', calories: 290, protein: 17.5, carbs: 35.0, fat: 9.5, fiber: 1.5, unit: '100g', servingSize: 300,
    portions: [{ label: 'Half plate (200g)', g: 200 }, { label: 'Full plate (350g)', g: 350 }] },
  { id: 'n011', name: 'Tandoori Chicken', category: 'North Indian', region: 'North India', calories: 195, protein: 29.0, carbs: 2.5, fat: 8.0, fiber: 0.5, unit: '100g', servingSize: 150,
    portions: [{ label: 'Quarter chicken (~250g)', g: 250 }, { label: 'Half chicken (~450g)', g: 450 }] },
  { id: 'n012', name: 'Khichdi', category: 'North Indian', region: 'North India', calories: 148, protein: 5.5, carbs: 25.0, fat: 3.5, fiber: 2.5, unit: '100g', servingSize: 200,
    portions: [{ label: 'Small bowl (200g)', g: 200 }, { label: 'Large bowl (300g)', g: 300 }] },

  // ═══════════════════════════════════════════════════════════════════
  // SNACKS & STREET FOOD (Pan India)
  // ═══════════════════════════════════════════════════════════════════
  { id: 'sf001', name: 'Samosa (Veg)', category: 'Snacks', region: 'Pan India', calories: 262, protein: 5.5, carbs: 32.0, fat: 13.0, fiber: 2.5, unit: 'piece (80g)', servingSize: 80,
    portions: [{ label: '1 samosa (80g)', g: 80 }, { label: '2 samosas (160g)', g: 160 }] },
  { id: 'sf002', name: 'Pakoda / Bhajiya (Veg)', category: 'Snacks', region: 'Pan India', calories: 285, protein: 7.5, carbs: 28.0, fat: 16.5, fiber: 3.0, unit: '100g', servingSize: 60,
    portions: [{ label: 'Small serve (60g)', g: 60 }, { label: 'Normal serve (120g)', g: 120 }] },
  { id: 'sf003', name: 'Poha', category: 'Snacks', region: 'Pan India', calories: 165, protein: 3.5, carbs: 32.0, fat: 3.5, fiber: 1.5, unit: '100g', servingSize: 150,
    portions: [{ label: 'Small plate (150g)', g: 150 }, { label: 'Large plate (250g)', g: 250 }] },
  { id: 'sf004', name: 'Vada Pav', category: 'Snacks', region: 'Pan India', calories: 295, protein: 7.5, carbs: 46.0, fat: 10.0, fiber: 3.0, unit: 'piece (130g)', servingSize: 130,
    portions: [{ label: '1 vada pav (130g)', g: 130 }, { label: '2 vada pavs (260g)', g: 260 }] },

  // ═══════════════════════════════════════════════════════════════════
  // BEVERAGES (General)
  // ═══════════════════════════════════════════════════════════════════
  { id: 'b001', name: 'Chai (Milk Tea, sweetened)', category: 'Beverages', region: 'Pan India', calories: 65, protein: 2.5, carbs: 8.5, fat: 2.5, fiber: 0.0, unit: '100ml', servingSize: 150,
    portions: [{ label: '1 small cup (100ml)', g: 100 }, { label: '1 large cup (200ml)', g: 200 }] },
  { id: 'b002', name: 'Lassi (Sweet)', category: 'Beverages', region: 'Pan India', calories: 148, protein: 5.5, carbs: 22.0, fat: 4.5, fiber: 0.0, unit: '100ml', servingSize: 250,
    portions: [{ label: '1 glass (250ml)', g: 250 }, { label: 'Large glass (350ml)', g: 350 }] },
  { id: 'b003', name: 'Buttermilk / Chaas (plain)', category: 'Beverages', region: 'Pan India', calories: 42, protein: 3.5, carbs: 5.0, fat: 1.0, fiber: 0.0, unit: '100ml', servingSize: 250,
    portions: [{ label: '1 glass (250ml)', g: 250 }] },

  // ═══════════════════════════════════════════════════════════════════
  // LENTILS & PULSES
  // ═══════════════════════════════════════════════════════════════════
  { id: 'l001', name: 'Dal Tadka (Yellow Lentil)', category: 'Dal', region: 'Pan India', calories: 120, protein: 7.5, carbs: 18.0, fat: 3.0, fiber: 5.5, unit: '100g', servingSize: 150,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Normal bowl (150g)', g: 150 }, { label: 'Large bowl (250g)', g: 250 }] },
  { id: 'l002', name: 'Moong Dal (cooked)', category: 'Dal', region: 'Pan India', calories: 105, protein: 7.0, carbs: 15.5, fat: 1.5, fiber: 4.5, unit: '100g', servingSize: 150,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Normal bowl (150g)', g: 150 }] },
  { id: 'l003', name: 'Masoor Dal (cooked)', category: 'Dal', region: 'Pan India', calories: 115, protein: 8.0, carbs: 16.5, fat: 1.5, fiber: 5.5, unit: '100g', servingSize: 150,
    portions: [{ label: 'Side serving (100g)', g: 100 }, { label: 'Normal bowl (150g)', g: 150 }] },

  // ═══════════════════════════════════════════════════════════════════
  // SWEETS (General)
  // ═══════════════════════════════════════════════════════════════════
  { id: 'sw001', name: 'Gulab Jamun', category: 'Sweets', region: 'Pan India', calories: 352, protein: 4.5, carbs: 60.0, fat: 11.0, fiber: 0.5, unit: '100g', servingSize: 50,
    portions: [{ label: '1 piece (50g)', g: 50 }, { label: '2 pieces (100g)', g: 100 }] },
  { id: 'sw002', name: 'Kheer (Rice Pudding)', category: 'Sweets', region: 'Pan India', calories: 165, protein: 5.0, carbs: 28.0, fat: 4.5, fiber: 0.3, unit: '100g', servingSize: 100,
    portions: [{ label: '½ cup (100g)', g: 100 }, { label: '1 cup (200g)', g: 200 }] },
  { id: 'sw003', name: 'Besan Ladoo', category: 'Sweets', region: 'Pan India', calories: 428, protein: 8.5, carbs: 60.0, fat: 18.0, fiber: 2.5, unit: '100g', servingSize: 50,
    portions: [{ label: '1 ladoo (50g)', g: 50 }, { label: '2 ladoos (100g)', g: 100 }] },

  // ═══════════════════════════════════════════════════════════════════
  // ADDITIONAL KERALA & INDIAN ITEMS (Documented IFCT / Recipe Yield Estimates)
  // Added after checking KeralaCalories dish list; values calculated independently.
  // ═══════════════════════════════════════════════════════════════════
  { id: 'kr011', name: 'White Rice (Steamed, Ponni / Regular)', category: 'Kerala Rice', region: 'Kerala', calories: 130, protein: 2.7, carbs: 28.2, fat: 0.3, fiber: 0.4, unit: '100g', servingSize: 150,
    sourceLabel: 'IFCT 2017 / NIN Hyderabad', isEstimate: false,
    aliases: ['white rice', 'vellari', 'steamed rice', 'choru', 'വെള്ള അരി'],
    portions: [{ label: '1 cup cooked (150g)', g: 150 }, { label: '1 large cup (200g)', g: 200 }, { label: '1 plate (250g)', g: 250 }] },
  { id: 'kr012', name: 'Pazham Kanji (Fermented Rice Kanji)', category: 'Kerala Rice', region: 'Kerala', calories: 68, protein: 1.6, carbs: 14.5, fat: 0.4, fiber: 0.6, unit: '100g', servingSize: 270,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['pazham kanji', 'pazhamkanji', 'fermented rice', 'പഴംകഞ്ഞി'],
    portions: [{ label: '1 bowl (270g)', g: 270 }, { label: 'Small bowl (180g)', g: 180 }] },
  { id: 'kr013', name: 'Ghee Rice (Neychoru)', category: 'Kerala Rice', region: 'Kerala', calories: 176, protein: 2.6, carbs: 27.8, fat: 5.8, fiber: 0.8, unit: '100g', servingSize: 200,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['ghee rice', 'neychoru', 'ney choru', 'നെയ് ചോറ്'],
    portions: [{ label: '1 cup (200g)', g: 200 }, { label: '1 plate (300g)', g: 300 }] },
  { id: 'kr014', name: 'Lemon Rice (Chitranna)', category: 'Kerala Rice', region: 'South India', calories: 148, protein: 2.9, carbs: 26.2, fat: 3.6, fiber: 1.0, unit: '100g', servingSize: 200,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['lemon rice', 'naranga choru', 'നാരങ്ങ ചോറ്'],
    portions: [{ label: '1 cup (200g)', g: 200 }, { label: 'Small bowl (150g)', g: 150 }] },
  { id: 'kr015', name: 'Curd Rice (Thayir Sadam)', category: 'Kerala Rice', region: 'South India', calories: 118, protein: 3.2, carbs: 19.2, fat: 3.1, fiber: 0.5, unit: '100g', servingSize: 200,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['curd rice', 'thayir choru', 'തൈര് ചോറ്'],
    portions: [{ label: '1 cup (200g)', g: 200 }, { label: 'Small bowl (150g)', g: 150 }] },
  { id: 'kr016', name: 'Coconut Rice (Thenga Choru)', category: 'Kerala Rice', region: 'South India', calories: 174, protein: 2.8, carbs: 25.0, fat: 7.0, fiber: 1.9, unit: '100g', servingSize: 200,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['coconut rice', 'thenga choru', 'തേങ്ങ ചോറ്'],
    portions: [{ label: '1 cup (200g)', g: 200 }, { label: 'Small bowl (150g)', g: 150 }] },
  { id: 'kr017', name: 'Tomato Rice (Thakkali Choru)', category: 'Kerala Rice', region: 'South India', calories: 142, protein: 2.7, carbs: 24.8, fat: 3.5, fiber: 1.1, unit: '100g', servingSize: 200,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['tomato rice', 'thakkali choru', 'തക്കാളി ചോറ്'],
    portions: [{ label: '1 cup (200g)', g: 200 }, { label: 'Small bowl (150g)', g: 150 }] },

  { id: 'kb016', name: 'Cheratta Puttu (Coconut Shell Puttu)', category: 'Kerala Breakfast', region: 'Kerala', calories: 204, protein: 4.2, carbs: 39.5, fat: 3.2, fiber: 1.8, unit: '100g', servingSize: 120,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['cheratta puttu', 'chiratta puttu', 'shell puttu', 'ചെരട്ട പുട്ട്'],
    portions: [{ label: '1 shell serving (120g)', g: 120 }, { label: '2 shell servings (240g)', g: 240 }] },
  { id: 'kb017', name: 'Kallappam (Fermented Toddy Appam)', category: 'Kerala Breakfast', region: 'Kerala', calories: 138, protein: 2.5, carbs: 25.2, fat: 2.8, fiber: 1.0, unit: 'piece (70g)', servingSize: 70,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['kallappam', 'toddy appam', 'കള്ളപ്പം'],
    portions: [{ label: '1 piece (70g)', g: 70 }, { label: '2 pieces (140g)', g: 140 }, { label: '3 pieces (210g)', g: 210 }] },
  { id: 'kb018', name: 'Ney Pathiri (Malabar Fried Rice Bread)', category: 'Kerala Breakfast', region: 'Kerala', calories: 152, protein: 2.2, carbs: 21.8, fat: 6.2, fiber: 0.8, unit: 'piece (45g)', servingSize: 45,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['ney pathiri', 'neypathiri', 'malabar ney pathiri', 'നെയ് പത്തിരി'],
    portions: [{ label: '1 small piece (45g)', g: 45 }, { label: '2 small pieces (90g)', g: 90 }, { label: '3 pieces (135g)', g: 135 }] },
  { id: 'kb019', name: 'Orotti (Roasted Rice & Coconut Flatbread)', category: 'Kerala Breakfast', region: 'Kerala', calories: 208, protein: 3.6, carbs: 37.4, fat: 4.9, fiber: 1.7, unit: 'piece (75g)', servingSize: 75,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['orotti', 'orotti kerala', 'rice coconut roti', 'ഒറോട്ടി'],
    portions: [{ label: '1 medium piece (75g)', g: 75 }, { label: '2 pieces (150g)', g: 150 }] },
  { id: 'kb020', name: 'Semiya Upma (Vermicelli Upma)', category: 'Kerala Breakfast', region: 'Kerala', calories: 154, protein: 3.8, carbs: 26.5, fat: 3.6, fiber: 1.1, unit: '100g', servingSize: 180,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['semiya upma', 'vermicelli upma', 'സേമിയ ഉപ്പുമാവ്'],
    portions: [{ label: '1 cup (180g)', g: 180 }, { label: '1 small bowl (120g)', g: 120 }] },

  { id: 's008', name: 'Ghee Dosa (Ney Dosa)', category: 'South Indian', region: 'South India', calories: 224, protein: 4.2, carbs: 31.0, fat: 8.8, fiber: 1.1, unit: 'piece (95g)', servingSize: 95,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['ghee dosa', 'ghee roast', 'ney dosa', 'നെയ് ദോശ'],
    portions: [{ label: '1 large dosa (95g)', g: 95 }, { label: '2 dosas (190g)', g: 190 }] },
  { id: 's009', name: 'Set Dosa (3 Small Spongy Dosas)', category: 'South Indian', region: 'South India', calories: 286, protein: 6.8, carbs: 51.0, fat: 5.8, fiber: 1.9, unit: '3 dosas (150g)', servingSize: 150,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['set dosa', 'സെറ്റ് ദോശ'],
    portions: [{ label: '3 small dosas (150g)', g: 150 }, { label: '2 small dosas (100g)', g: 100 }] },

  { id: 'n014', name: 'Poori (Whole Wheat Puffed Bread)', category: 'North Indian', region: 'Pan India', calories: 114, protein: 2.5, carbs: 15.8, fat: 4.6, fiber: 2.1, unit: 'piece (32g)', servingSize: 32,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['poori', 'puri', 'പൂരി'],
    portions: [{ label: '1 small poori (32g)', g: 32 }, { label: '2 pooris (64g)', g: 64 }, { label: '3 small pooris (96g)', g: 96 }] },
  { id: 'n015', name: 'Plain Paratha (Wheat Tawa Paratha)', category: 'North Indian', region: 'Pan India', calories: 198, protein: 5.1, carbs: 30.5, fat: 6.1, fiber: 4.2, unit: 'piece (65g)', servingSize: 65,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['paratha', 'plain paratha', 'wheat paratha', 'പറാത്ത'],
    portions: [{ label: '1 medium paratha (65g)', g: 65 }, { label: '2 parathas (130g)', g: 130 }] },
  { id: 'n016', name: 'Veg Pulao (Vegetable Pulao)', category: 'North Indian', region: 'Pan India', calories: 145, protein: 3.1, carbs: 24.8, fat: 3.7, fiber: 1.5, unit: '100g', servingSize: 190,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['pulao', 'veg pulao', 'vegetable pulao', 'പുലാവ്'],
    portions: [{ label: '1 cup (190g)', g: 190 }, { label: '1 plate (260g)', g: 260 }] },
  { id: 'bk007', name: 'Veg Biriyani (Vegetable Biriyani)', category: 'Biriyani', region: 'Pan India', calories: 178, protein: 4.0, carbs: 27.5, fat: 5.6, fiber: 2.2, unit: '100g', servingSize: 250,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['veg biryani', 'veg biriyani', 'vegetable biryani', 'വെജ് ബിരിയാണി'],
    portions: [{ label: '1 medium plate (250g)', g: 250 }, { label: '1 large plate (350g)', g: 350 }] },

  { id: 'ks012', name: 'Undampori (Kerala Sweet Banana Wheat Fritter)', category: 'Kerala Snacks', region: 'Kerala', calories: 228, protein: 3.5, carbs: 36.4, fat: 7.6, fiber: 1.6, unit: 'piece (65g)', servingSize: 65,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['undampori', 'undanpori', 'sweet bonda', 'ഉണ്ടൻപൊരി'],
    portions: [{ label: '1 piece (65g)', g: 65 }, { label: '2 pieces (130g)', g: 130 }] },
  { id: 'ks013', name: 'Kuzhalappam (Crisp Rice Tubes)', category: 'Kerala Snacks', region: 'Kerala', calories: 176, protein: 2.5, carbs: 23.0, fat: 8.1, fiber: 0.8, unit: '3 pieces (36g)', servingSize: 36,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['kuzhalappam', 'kuzhal appam', 'കുഴലപ്പം'],
    portions: [{ label: '3 pieces (36g)', g: 36 }, { label: '6 pieces (72g)', g: 72 }, { label: '1 piece (12g)', g: 12 }] },
  { id: 'ks014', name: 'Aval Nanachathu (Sweet Flattened Rice Mix)', category: 'Kerala Snacks', region: 'Kerala', calories: 312, protein: 4.1, carbs: 52.5, fat: 9.2, fiber: 2.4, unit: 'cup (120g)', servingSize: 120,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['aval nanachathu', 'aval vilayichathu', 'അവൽ നനച്ചത്'],
    portions: [{ label: '1 cup (120g)', g: 120 }, { label: '½ cup (60g)', g: 60 }] },
  { id: 'ks015', name: 'Parippu Vada (Chana Dal Fritter)', category: 'Kerala Snacks', region: 'Kerala', calories: 142, protein: 5.2, carbs: 15.4, fat: 6.6, fiber: 2.8, unit: 'piece (45g)', servingSize: 45,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['parippu vada', 'parippuvada', 'dal vada', 'പരിപ്പ് വട'],
    portions: [{ label: '1 piece (45g)', g: 45 }, { label: '2 pieces (90g)', g: 90 }] },
  { id: 'ks016', name: 'Sharkara Varatti (Jaggery Banana Chips)', category: 'Kerala Snacks', region: 'Kerala', calories: 465, protein: 2.1, carbs: 64.5, fat: 22.0, fiber: 3.2, unit: '100g', servingSize: 30,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['sharkara varatti', 'sarkara varatti', 'jaggery chips', 'ശർക്കര വരട്ടി'],
    portions: [{ label: '1 small handful (30g)', g: 30 }, { label: 'Large handful (60g)', g: 60 }] },
  { id: 'ks017', name: 'Cutlet (Kerala Vegetable Cutlet)', category: 'Kerala Snacks', region: 'Kerala', calories: 148, protein: 3.1, carbs: 18.8, fat: 6.7, fiber: 1.8, unit: 'piece (60g)', servingSize: 60,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['cutlet', 'veg cutlet', 'kerala cutlet', 'കട്ട്‌ലെറ്റ്'],
    portions: [{ label: '1 piece (60g)', g: 60 }, { label: '2 pieces (120g)', g: 120 }] },
  { id: 'ks018', name: 'Roasted Peanuts (Dry Roasted)', category: 'Snacks', region: 'Pan India', calories: 585, protein: 25.8, carbs: 16.1, fat: 49.7, fiber: 8.0, unit: '100g', servingSize: 30,
    sourceLabel: 'IFCT 2017 / NIN Hyderabad', isEstimate: false,
    aliases: ['roasted peanuts', 'peanuts', 'nilakkadala', 'വറുത്ത കടല'],
    portions: [{ label: '1 small handful (30g)', g: 30 }, { label: '2 tbsp (20g)', g: 20 }] },
  { id: 'ks019', name: 'Cherupayar Sundal (Steamed Green Gram)', category: 'Kerala Snacks', region: 'Kerala', calories: 128, protein: 8.2, carbs: 19.0, fat: 2.0, fiber: 4.8, unit: '100g', servingSize: 100,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['cherupayar sundal', 'ചെറുപയർ സുണ്ടൽ'],
    portions: [{ label: '1 small bowl (100g)', g: 100 }, { label: '1 cup (150g)', g: 150 }] },
  { id: 'ks020', name: 'Kadala Sundal (Steamed Black Chickpea)', category: 'Kerala Snacks', region: 'Kerala', calories: 155, protein: 8.0, carbs: 23.5, fat: 3.2, fiber: 6.8, unit: '100g', servingSize: 100,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['kadala sundal', 'കടല സുണ്ടൽ'],
    portions: [{ label: '1 small bowl (100g)', g: 100 }, { label: '1 cup (150g)', g: 150 }] },
  { id: 'sf005', name: 'Bonda (Potato Stuffed Batter Fry)', category: 'Snacks', region: 'South India', calories: 135, protein: 2.8, carbs: 16.8, fat: 6.3, fiber: 1.5, unit: 'piece (50g)', servingSize: 50,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['bonda', 'aloo bonda', 'mysore bonda', 'ബോണ്ട'],
    portions: [{ label: '1 piece (50g)', g: 50 }, { label: '2 small pieces (100g)', g: 100 }] },

  { id: 'kp010', name: 'Neyyappam (Fried Rice-Jaggery-Ghee Cake)', category: 'Kerala Sweets', region: 'Kerala', calories: 162, protein: 1.8, carbs: 25.5, fat: 5.8, fiber: 0.5, unit: 'piece (50g)', servingSize: 50,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['neyyappam', 'ney appam', 'നെയ്യപ്പം'],
    portions: [{ label: '1 piece (50g)', g: 50 }, { label: '2 small pieces (100g)', g: 100 }] },
  { id: 'kp011', name: 'Kinnathappam (Steamed Coconut-Rice Plate Cake)', category: 'Kerala Sweets', region: 'Kerala', calories: 148, protein: 1.6, carbs: 24.8, fat: 4.6, fiber: null, unit: 'slice (60g)', servingSize: 60,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['kinnathappam', 'kinnathu appam', 'കിണ്ണത്തപ്പം'],
    portions: [{ label: '1 slice (60g)', g: 60 }, { label: '2 slices (120g)', g: 120 }] },
  { id: 'kp012', name: 'Chakka Pradhaman (Jackfruit Jaggery Payasam)', category: 'Kerala Sweets', region: 'Kerala', calories: 205, protein: 2.0, carbs: 36.5, fat: 6.2, fiber: 1.4, unit: '100g', servingSize: 120,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['chakka pradhaman', 'chakka payasam', 'ചക്ക പ്രഥമൻ'],
    portions: [{ label: '1 small cup (120g)', g: 120 }, { label: '1 cup (200g)', g: 200 }] },
  { id: 'kp013', name: 'Boli (Trivandrum Sweet Dal Flatbread)', category: 'Kerala Sweets', region: 'Kerala', calories: 215, protein: 5.0, carbs: 35.0, fat: 6.2, fiber: 1.8, unit: 'piece (60g)', servingSize: 60,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['boli', 'trivandrum boli', 'ബോളി'],
    portions: [{ label: '1 piece (60g)', g: 60 }, { label: '2 pieces (120g)', g: 120 }] },
  { id: 'sw004', name: 'Laddu (Boondi Laddu)', category: 'Sweets', region: 'Pan India', calories: 185, protein: 3.2, carbs: 26.5, fat: 7.4, fiber: null, unit: 'piece (45g)', servingSize: 45,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['laddu', 'ladoo', 'ലഡ്ഡു'],
    portions: [{ label: '1 medium piece (45g)', g: 45 }, { label: '2 pieces (90g)', g: 90 }] },
  { id: 'sw005', name: 'Mysore Pak', category: 'Sweets', region: 'South India', calories: 206, protein: 2.8, carbs: 21.0, fat: 12.5, fiber: null, unit: 'piece (40g)', servingSize: 40,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['mysore pak', 'മൈസൂർ പാക്'],
    portions: [{ label: '1 piece (40g)', g: 40 }, { label: '2 pieces (80g)', g: 80 }] },
  { id: 'sw006', name: 'Jalebi', category: 'Sweets', region: 'Pan India', calories: 135, protein: 1.2, carbs: 24.5, fat: 3.6, fiber: null, unit: 'piece (35g)', servingSize: 35,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['jalebi', 'ജലേബി'],
    portions: [{ label: '1 piece (35g)', g: 35 }, { label: '2 medium pieces (70g)', g: 70 }] },

  { id: 'kt007', name: 'Kappa Puzhukku (Tapioca & Coconut Mash)', category: 'Kappa & Tubers', region: 'Kerala', calories: 172, protein: 1.8, carbs: 33.2, fat: 3.5, fiber: 2.4, unit: '100g', servingSize: 180,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['kappa puzhukku', 'puzhukku', 'കപ്പ പുഴുക്ക്'],
    portions: [{ label: '1 cup (180g)', g: 180 }, { label: '1 small bowl (120g)', g: 120 }] },

  { id: 'th021', name: 'Kaya Mezhukkupuratti (Raw Banana Stir-Fry)', category: 'Thoran', region: 'Kerala', calories: 128, protein: 1.3, carbs: 19.2, fat: 5.2, fiber: 2.1, unit: '100g', servingSize: 100,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['kaya mezhukkupuratti', 'mezhukkupuratti', 'കായ മെഴുക്കുപുരട്ടി', 'മെഴുക്കുപുരട്ടി'],
    portions: [{ label: '1 small bowl (100g)', g: 100 }, { label: 'Side serve (75g)', g: 75 }] },
  { id: 'th022', name: 'Potato Mezhukkupuratti', category: 'Thoran', region: 'Kerala', calories: 134, protein: 2.1, carbs: 19.5, fat: 5.5, fiber: 1.9, unit: '100g', servingSize: 100,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['potato mezhukkupuratti', 'mezhukkupuratti', 'ഉരുളക്കിഴങ്ങ് മെഴുക്കുപുരട്ടി'],
    portions: [{ label: '1 small bowl (100g)', g: 100 }, { label: 'Side serve (75g)', g: 75 }] },

  { id: 'ksd015', name: 'Varutharacha Sambar (Roasted Coconut Sambar)', category: 'Sadya', region: 'Kerala', calories: 86, protein: 3.3, carbs: 9.5, fat: 3.8, fiber: 2.8, unit: '100g', servingSize: 180,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['varutharacha sambar', 'വറുത്തരച്ച സാമ്പാർ'],
    portions: [{ label: '1 cup (180g)', g: 180 }, { label: '1 small bowl (120g)', g: 120 }] },
  { id: 'ksd016', name: 'Kalan (Thick Yam & Yoghurt Curry)', category: 'Sadya', region: 'Kerala', calories: 114, protein: 2.8, carbs: 9.8, fat: 7.1, fiber: 1.6, unit: '100g', servingSize: 100,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['kalan', 'kaalan', 'kurukku kalan', 'കാളൻ'],
    portions: [{ label: '1 small bowl (100g)', g: 100 }, { label: 'Sadya serve (60g)', g: 60 }] },
  { id: 'ksd017', name: 'Koottu Curry (Black Chickpea & Yam)', category: 'Sadya', region: 'Kerala', calories: 148, protein: 4.2, carbs: 19.0, fat: 6.2, fiber: 3.5, unit: '100g', servingSize: 100,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['koottu curry', 'kootu curry', 'കൂട്ടുകറി'],
    portions: [{ label: '1 small bowl (100g)', g: 100 }, { label: 'Normal serving (150g)', g: 150 }] },

  { id: 'kc023', name: 'Green Peas Curry (Pattani Masala)', category: 'Kerala Curry', region: 'Kerala', calories: 122, protein: 6.8, carbs: 15.5, fat: 3.6, fiber: 4.8, unit: '100g', servingSize: 150,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['green peas curry', 'pattani curry', 'പട്ടാണി കറി'],
    portions: [{ label: '1 small bowl (150g)', g: 150 }, { label: '1 cup (200g)', g: 200 }] },
  { id: 'kc024', name: 'Vegetable Kurma (Kerala Style)', category: 'Kerala Curry', region: 'Kerala', calories: 118, protein: 2.8, carbs: 11.5, fat: 6.8, fiber: 2.6, unit: '100g', servingSize: 180,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['vegetable kurma', 'veg kurma', 'വെജിറ്റബിൾ കുറുമ'],
    portions: [{ label: '1 cup (180g)', g: 180 }, { label: '1 small bowl (120g)', g: 120 }] },
  { id: 'kc025', name: 'Ulli Theeyal (Shallot Roasted Coconut Curry)', category: 'Kerala Curry', region: 'Kerala', calories: 136, protein: 2.2, carbs: 11.0, fat: 9.2, fiber: 2.8, unit: '100g', servingSize: 100,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['ulli theeyal', 'theeyal', 'ഉള്ളി തീയൽ'],
    portions: [{ label: '1 small bowl (100g)', g: 100 }, { label: 'Side serve (60g)', g: 60 }] },
  { id: 'kc026', name: 'Tomato Curry (Thakkali Curry, Kerala)', category: 'Kerala Curry', region: 'Kerala', calories: 82, protein: 1.8, carbs: 7.5, fat: 5.0, fiber: 1.5, unit: '100g', servingSize: 150,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['tomato curry', 'thakkali curry', 'തക്കാളി കറി'],
    portions: [{ label: '1 cup (150g)', g: 150 }, { label: 'Small bowl (100g)', g: 100 }] },
  { id: 'kc027', name: 'Mathi Curry (Sardine Coconut Curry)', category: 'Kerala Curry', region: 'Kerala', calories: 148, protein: 16.8, carbs: 4.2, fat: 7.2, fiber: 1.0, unit: '100g', servingSize: 150,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['mathi curry', 'sardine curry', 'മത്തി കറി'],
    portions: [{ label: '1 bowl w/ 2 small fish (150g)', g: 150 }, { label: 'Large bowl (200g)', g: 200 }] },
  { id: 'kc028', name: 'Ayala Curry (Mackerel Fish Curry)', category: 'Kerala Curry', region: 'Kerala', calories: 144, protein: 17.2, carbs: 4.0, fat: 6.6, fiber: 1.0, unit: '100g', servingSize: 150,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['ayala curry', 'mackerel curry', 'അയല കറി'],
    portions: [{ label: '1 bowl w/ 1 piece (150g)', g: 150 }, { label: 'Large bowl (200g)', g: 200 }] },
  { id: 'kc029', name: 'Kerala Fish Fry (Meen Varuthathu)', category: 'Kerala Curry', region: 'Kerala', calories: 212, protein: 22.5, carbs: 3.2, fat: 12.0, fiber: 0.5, unit: '100g', servingSize: 100,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['fish fry', 'meen fry', 'meen varuthathu', 'മീൻ വറുത്തത്'],
    portions: [{ label: '1 medium piece (100g)', g: 100 }, { label: 'Large piece (150g)', g: 150 }] },
  { id: 'kc030', name: 'Sardine Fry (Mathi Varuthathu)', category: 'Kerala Curry', region: 'Kerala', calories: 224, protein: 21.0, carbs: 3.0, fat: 14.0, fiber: 0.5, unit: '100g', servingSize: 90,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['sardine fry', 'mathi fry', 'mathi varuthathu', 'മത്തി വറുത്തത്'],
    portions: [{ label: '2 small fish (90g)', g: 90 }, { label: '3 small fish (135g)', g: 135 }] },
  { id: 'kc031', name: 'Prawns Roast (Chemmeen Roast)', category: 'Kerala Curry', region: 'Kerala', calories: 182, protein: 20.5, carbs: 6.2, fat: 8.5, fiber: 1.2, unit: '100g', servingSize: 120,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['prawns roast', 'chemmeen roast', 'ചെമ്മീൻ റോസ്റ്റ്'],
    portions: [{ label: '1 small bowl (120g)', g: 120 }, { label: 'Large serving (180g)', g: 180 }] },
  { id: 'kc032', name: 'Squid Roast (Kanava Roast)', category: 'Kerala Curry', region: 'Kerala', calories: 168, protein: 19.5, carbs: 5.8, fat: 7.4, fiber: 1.0, unit: '100g', servingSize: 120,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['squid roast', 'kanava roast', 'koonthal roast', 'കണവ റോസ്റ്റ്'],
    portions: [{ label: '1 small bowl (120g)', g: 120 }, { label: 'Large serving (180g)', g: 180 }] },
  { id: 'kc033', name: 'Chicken Roast (Nadan Chicken Roast)', category: 'Kerala Curry', region: 'Kerala', calories: 205, protein: 22.5, carbs: 6.5, fat: 10.0, fiber: 1.2, unit: '100g', servingSize: 140,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['chicken roast', 'nadan chicken roast', 'ചിക്കൻ റോസ്റ്റ്'],
    portions: [{ label: '1 small plate (140g)', g: 140 }, { label: 'Large plate (200g)', g: 200 }] },
  { id: 'kc034', name: 'Kerala Chicken Fry', category: 'Kerala Curry', region: 'Kerala', calories: 246, protein: 24.5, carbs: 4.0, fat: 14.6, fiber: 0.6, unit: '100g', servingSize: 150,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['chicken fry', 'nadan chicken fry', 'ചിക്കൻ ഫ്രൈ'],
    portions: [{ label: '3 medium pieces (150g)', g: 150 }, { label: '2 pieces (100g)', g: 100 }] },
  { id: 'kc035', name: 'Chicken Stew (Kerala Ishtew)', category: 'Kerala Curry', region: 'Kerala', calories: 152, protein: 15.8, carbs: 6.8, fat: 7.0, fiber: 1.2, unit: '100g', servingSize: 200,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['chicken stew', 'chicken ishtew', 'ചിക്കൻ സ്റ്റ്യൂ'],
    portions: [{ label: '1 bowl w/ 2 pieces (200g)', g: 200 }, { label: 'Small bowl (140g)', g: 140 }] },
  { id: 'kc036', name: 'Beef Roast (Nadan Beef Roast)', category: 'Kerala Curry', region: 'Kerala', calories: 228, protein: 24.0, carbs: 6.0, fat: 12.0, fiber: 1.2, unit: '100g', servingSize: 140,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['beef roast', 'nadan beef roast', 'ബീഫ് റോസ്റ്റ്'],
    portions: [{ label: '1 small plate (140g)', g: 140 }, { label: 'Large plate (200g)', g: 200 }] },
  { id: 'kc037', name: 'Mutton Curry (Nadan Mutton Curry)', category: 'Kerala Curry', region: 'Kerala', calories: 188, protein: 19.5, carbs: 4.8, fat: 10.2, fiber: 1.0, unit: '100g', servingSize: 180,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['mutton curry', 'nadan mutton curry', 'മട്ടൺ കറി'],
    portions: [{ label: '1 bowl w/ 2 pieces (180g)', g: 180 }, { label: 'Small bowl (120g)', g: 120 }] },
  { id: 'kc038', name: 'Boiled Egg (Whole, Large)', category: 'Kerala Curry', region: 'Pan India', calories: 78, protein: 6.5, carbs: 0.6, fat: 5.3, fiber: 0.0, unit: 'egg (50g)', servingSize: 50,
    sourceLabel: 'IFCT 2017 / NIN Hyderabad', isEstimate: false,
    aliases: ['boiled egg', 'egg', 'puzhungiyamutta', 'പുഴുങ്ങിയ മുട്ട'],
    portions: [{ label: '1 large egg (50g)', g: 50 }, { label: '2 eggs (100g)', g: 100 }] },
  { id: 'kc039', name: 'Egg Omelette (Plain / Kerala Masala)', category: 'Kerala Curry', region: 'Pan India', calories: 198, protein: 13.2, carbs: 2.8, fat: 14.8, fiber: 0.5, unit: '2 eggs (120g)', servingSize: 120,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['omelette', 'egg omelette', 'masala omelette', 'ഓംലെറ്റ്'],
    portions: [{ label: '2-egg omelette (120g)', g: 120 }, { label: '1-egg omelette (60g)', g: 60 }] },
  { id: 'kc040', name: 'Duck Roast (Tharavu Roast)', category: 'Kerala Curry', region: 'Kerala', calories: 242, protein: 21.5, carbs: 5.5, fat: 15.0, fiber: 1.0, unit: '100g', servingSize: 150,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['duck roast', 'tharavu roast', 'താറാവ് റോസ്റ്റ്'],
    portions: [{ label: '1 small plate (150g)', g: 150 }, { label: 'Large plate (220g)', g: 220 }] },
  { id: 'kc041', name: 'Curd (Plain Home Curd / Thayir)', category: 'Sadya', region: 'Pan India', calories: 62, protein: 3.2, carbs: 4.6, fat: 3.4, fiber: 0.0, unit: '100g', servingSize: 100,
    sourceLabel: 'IFCT 2017 / NIN Hyderabad', isEstimate: false,
    aliases: ['curd', 'thayir', 'dahi', 'plain curd', 'തൈര്'],
    portions: [{ label: '1 small bowl (100g)', g: 100 }, { label: '1 cup (200g)', g: 200 }] },
  { id: 'kc042', name: 'Raita (Onion Tomato Curd Raita)', category: 'Sadya', region: 'Pan India', calories: 54, protein: 2.5, carbs: 4.8, fat: 2.6, fiber: 0.7, unit: '100g', servingSize: 100,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['raita', 'onion raita', 'thayir pachadi', 'റൈത'],
    portions: [{ label: '1 small bowl (100g)', g: 100 }, { label: '1 cup (180g)', g: 180 }] },
  { id: 'kc043', name: 'Salad (Fresh Cucumber Tomato Onion)', category: 'Sadya', region: 'Pan India', calories: 22, protein: 1.1, carbs: 4.2, fat: 0.2, fiber: 1.5, unit: '100g', servingSize: 120,
    sourceLabel: 'IFCT 2017 Raw Vegetables', isEstimate: false,
    aliases: ['salad', 'veg salad', 'green salad', 'സലാഡ്'],
    portions: [{ label: '1 bowl (120g)', g: 120 }, { label: 'Large bowl (200g)', g: 200 }] },
  { id: 'kf001', name: 'Nendran Banana (Ripe Ethapazham)', category: 'Kerala Snacks', region: 'Kerala', calories: 116, protein: 1.2, carbs: 27.2, fat: 0.3, fiber: 2.0, unit: '100g', servingSize: 120,
    sourceLabel: 'IFCT 2017 / NIN Hyderabad', isEstimate: false,
    aliases: ['nendran banana', 'ethapazham', 'banana', 'നേന്ത്രപ്പഴം'],
    portions: [{ label: '1 medium banana (120g)', g: 120 }, { label: '1 small banana (85g)', g: 85 }] },

  { id: 'kbev006', name: 'Black Coffee (Kattan Kaappi, No Sugar)', category: 'Beverages', region: 'Kerala', calories: 2, protein: 0.1, carbs: 0.0, fat: 0.0, fiber: 0.0, unit: '100ml', servingSize: 150,
    sourceLabel: 'IFCT / Brewed Coffee', isEstimate: false,
    aliases: ['black coffee', 'kattan kappi', 'kattan kaappi', 'കട്ടൻ കാപ്പി'],
    portions: [{ label: '1 cup without sugar (150ml)', g: 150 }] },
  { id: 'kbev007', name: 'Lime Juice (Naranga Vellam, Sweetened)', category: 'Beverages', region: 'Kerala', calories: 28, protein: 0.1, carbs: 7.2, fat: 0.0, fiber: 0.1, unit: '100ml', servingSize: 240,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['lime juice', 'lemon juice', 'naranga vellam', 'നാരങ്ങ വെള്ളം'],
    portions: [{ label: '1 glass w/ sugar (240ml)', g: 240 }] },
  { id: 'kbev008', name: 'Banana Shake (Pazham Milkshake)', category: 'Beverages', region: 'Kerala', calories: 84, protein: 2.6, carbs: 13.2, fat: 2.4, fiber: 0.6, unit: '100ml', servingSize: 300,
    sourceLabel: 'Documented Recipe Estimate (Ingredients & Yield)', isEstimate: true,
    aliases: ['banana shake', 'pazham shake', 'പഴം ഷേക്ക്'],
    portions: [{ label: '1 glass (300ml)', g: 300 }] },
];

const ESTIMATE_CATEGORIES = new Set([
  'Thoran', 'Avial', 'Sadya', 'Kerala Curry', 'Biriyani',
  'Kerala Sweets', 'Kappa & Tubers', 'North Indian', 'Chutneys', 'Kerala Snacks',
]);

const EXTRA_ALIASES = {
  kr001: ['matta', 'rosematta', 'red rice', 'choru', 'kerala rice', 'kerala matta rice', 'മട്ട അരി', 'ചോറ്'],
  kr002: ['palakkadan matta', 'choru', 'red rice', 'മട്ട അരി'],
  kr004: ['jeerakasala', 'biryani rice', 'biriyani rice', 'kaima rice', 'ബിരിയാണി ചോറ്'],
  kr007: ['kanji', 'congee', 'rice porridge', 'കഞ്ഞി'],
  kb001: ['puttu', 'pittu', 'rice puttu', 'പുട്ട്'],
  kb002: ['wheat puttu', 'godhambu puttu', 'ഗോതമ്പ് പുട്ട്'],
  kb003: ['ragi puttu', 'finger millet puttu', 'റാഗി പുട്ട്'],
  kb005: ['അപ്പം', 'പാലപ്പം'],
  kb006: ['vellayappam', 'വെള്ളയപ്പം'],
  kb007: ['idiyappam', 'noolputtu', 'nool puttu', 'string hoppers', 'ഇടിയപ്പം', 'നൂൽപുട്ട്'],
  kb009: ['parotta', 'porotta', 'malabar parotta', 'barotta', 'പൊറോട്ട', 'കേരള പൊറോട്ട'],
  kb010: ['pathiri', 'ari pathiri', 'aripathiri', 'പത്തിരി', 'അരി പത്തിരി'],
  kb012: ['upma', 'uppumavu', 'rava upma', 'ഉപ്പുമാവ്'],
  th001: ['thoran', 'cabbage thoran', 'തോരൻ', 'കാബേജ് തോരൻ'],
  th002: ['thoran', 'beans thoran', 'ബീൻസ് തോരൻ'],
  th003: ['carrot thoran', 'കാരറ്റ് തോരൻ'],
  th004: ['beetroot thoran', 'ബീറ്റ്റൂട്ട് തോരൻ'],
  th020: ['aval upma', 'poha', 'അവൽ ഉപ്പുമാവ്'],
  kc001: ['fish curry', 'meen curry', 'മീൻ കറി', 'കേരള മീൻ കറി'],
  kc003: ['meen moilee', 'fish molee', 'മീൻ മോളി'],
  kc004: ['prawns curry', 'chemmeen curry', 'ചെമ്മീൻ കറി'],
  kc005: ['chicken curry', 'nadan chicken curry', 'ചിക്കൻ കറി', 'നാടൻ ചിക്കൻ കറി'],
  kc006: ['beef curry', 'ബീഫ് കറി'],
  kc007: ['beef fry', 'bdf', 'erachi olathiyathu', 'kerala beef fry', 'ബീഫ് ഫ്രൈ'],
  kc008: ['mutton stew', 'മട്ടൺ സ്റ്റ്യൂ'],
  kc009: ['vegetable stew', 'veg stew', 'വെജിറ്റബിൾ സ്റ്റ്യൂ'],
  kc011: ['duck curry', 'tharavu curry', 'താറാവ് കറി'],
  kc012: ['parippu curry', 'പരിപ്പ് കറി'],
  kc013: ['cherupayar curry', 'ചെറുപയർ കറി'],
  kc014: ['kadala curry', 'kadala', 'black chickpea curry', 'കടല കറി'],
  kc020: ['inji curry', 'injicurry', 'inji puli', 'ഇഞ്ചി കറി'],
  kc021: ['മുട്ട കറി'],
  kc022: ['മുട്ട റോസ്റ്റ്'],
  ksd001: ['olan', 'ഓലൻ'],
  ksd002: ['erissery', 'എരിശ്ശേരി'],
  ksd004: ['moru curry', 'pulissery', 'മോര് കറി', 'പുളിശ്ശേരി'],
  ksd006: ['pachadi', 'പച്ചടി'],
  ksd008: ['kichadi', 'കിച്ചടി'],
  ksd009: ['lemon pickle', 'naranga achaar', 'നാരങ്ങ അച്ചാർ'],
  ksd010: ['mango pickle', 'manga achaar', 'മാങ്ങ അച്ചാർ'],
  ksd011: ['pappadam', 'papadam', 'പപ്പടം'],
  ksd014: ['sambar', 'sambhar', 'sadya sambar', 'സാമ്പാർ'],
  av001: ['avial', 'aviyal', 'അവിയൽ'],
  bk001: ['malabar chicken biryani', 'chicken biryani', 'chicken biriyani', 'biryani', 'biriyani', 'ചിക്കൻ ബിരിയാണി'],
  bk002: ['kozhikode chicken biryani', 'calicut biryani', 'biryani'],
  bk003: ['thalassery chicken biryani', 'thalassery biryani', 'biryani'],
  bk004: ['mutton biryani', 'kerala mutton biryani', 'biryani'],
  bk005: ['beef biryani', 'kerala beef biryani', 'biryani'],
  bk006: ['prawn biryani', 'chemmeen biryani', 'biryani'],
  kt001: ['kappa', 'tapioca', 'boiled tapioca', 'maracheeni', 'കപ്പ', 'കപ്പ പുഴുങ്ങിയത്'],
  kt003: ['kappa biryani', 'kappa biriyani', 'tapioca biryani', 'കപ്പ ബിരിയാണി'],
  kp001: ['ada pradhaman', 'അട പ്രഥമൻ'],
  kp002: ['palada payasam', 'payasam', 'പായസം', 'പാലട പായസം'],
  kp003: ['semiya payasam', 'സേമിയ പായസം'],
  kp004: ['parippu payasam', 'cherupayar payasam', 'പരിപ്പ് പായസം'],
  kp006: ['unniyappam', 'ഉണ്ണിയപ്പം'],
  kp007: ['പഴംപൊരി'],
  kp008: ['halwa', 'kozhikode halwa', 'കോഴിക്കോട് ഹൽവ', 'ഹൽവ'],
  ks001: ['banana chips', 'upperi', 'നേന്ത്രക്കായ വറുത്തത്'],
  ks003: ['murukku', 'മുറുക്ക്'],
  ks004: ['achappam', 'അച്ചപ്പം'],
  ks005: ['mixture', 'മിക്സ്ചർ'],
  ks006: ['kozhukatta', 'കൊഴുക്കട്ട'],
  ks007: ['ada', 'ela ada', 'elayada', 'അട', 'ഇലയട'],
  ks008: ['sukhiyan', 'സുഖിയൻ'],
  ks010: ['vattayappam', 'വട്ടയപ്പം'],
  kbev001: ['tender coconut water', 'coconut water', 'ilanir', 'ഇളനീര്'],
  kbev002: ['coffee', 'filter coffee', 'കാപ്പി'],
  kbev003: ['black tea', 'sulaimani', 'kattan chaya', 'കട്ടൻ ചായ'],
  kbev004: ['chaya', 'milk tea', 'kerala tea', 'tea', 'ചായ', 'പാൽ ചായ'],
  kbev005: ['moru', 'buttermilk', 'plain buttermilk', 'sambharam', 'മോര്', 'സംഭാരം'],
  kch001: ['coconut chutney', 'thenga chammanthi', 'തേങ്ങ ചമ്മന്തി'],
  kch002: ['tomato chutney', 'തക്കാളി ചമ്മന്തി'],
  b001: ['chai', 'chaya', 'tea', 'masala chai', 'tea with sugar', 'മസാല ചായ'],
  b002: ['lassi', 'sweet lassi', 'ലസ്സി'],
  s001: ['idli', 'idly', 'ഇഡലി'],
  s002: ['dosa', 'plain dosa', 'ദോശ'],
  s003: ['masala dosa', 'മസാല ദോശ'],
  s005: ['uzhunnu vada', 'medu vada', 'ഉഴുന്ന് വട'],
  s006: ['rasam', 'രസം'],
  s007: ['sambar', 'sambhar', 'സാമ്പാർ'],
  l001: ['dal', 'dal fry', 'dal tadka', 'ദാൽ', 'ദാൽ ഫ്രൈ'],
  n004: ['paneer curry', 'paneer butter masala', 'പനീർ കറി'],
  n006: ['rajma', 'rajma masala', 'രാജ്മ'],
  n005: ['chole', 'chana masala', 'ചോലെ'],
  n007: ['chapati', 'chappathi', 'roti', 'ചപ്പാത്തി', 'റോട്ടി'],
  n008: ['naan', 'നാൻ'],
  n009: ['aloo paratha', 'ആലൂ പറാത്ത'],
  sf001: ['samosa', 'സമോസ'],
  sf003: ['poha', 'പോഹ'],
};

function buildAutoAliases(item) {
  const list = new Set(item.aliases || []);
  const extra = EXTRA_ALIASES[item.id] || [];
  extra.forEach((a) => list.add(a));
  const lower = item.name.toLowerCase();
  if (lower.includes('biriyani')) list.add(lower.replace(/biriyani/g, 'biryani'));
  if (lower.includes('biryani')) list.add(lower.replace(/biryani/g, 'biriyani'));
  if (lower.includes('avial')) list.add(lower.replace(/avial/g, 'aviyal'));
  if (lower.includes('sambar')) list.add(lower.replace(/sambar/g, 'sambhar'));
  if (lower.includes('parotta')) list.add(lower.replace(/parotta/g, 'porotta'));
  const baseName = lower.replace(/\s*\([^)]*\)/g, '').trim();
  if (baseName) list.add(baseName);
  return [...list];
}

export const indianFoodsDB = rawIndianFoodsDB.map((item) => {
  const defaultEstimate = ESTIMATE_CATEGORIES.has(item.category);
  const isEstimate = item.isEstimate ?? defaultEstimate;
  const sourceLabel = item.sourceLabel ?? (isEstimate ? 'IFCT / Homemade Estimate' : 'IFCT 2017 / NIN Hyderabad');
  return {
    ...item,
    aliases: buildAutoAliases(item),
    sourceLabel,
    isEstimate,
  };
});

export const categories = [...new Set(indianFoodsDB.map((f) => f.category))];
export const regions = [...new Set(indianFoodsDB.map((f) => f.region))];

function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/biryani/g, 'biriyani')
    .replace(/aviyal/g, 'avial')
    .replace(/sambhar/g, 'sambar')
    .replace(/porotta/g, 'parotta')
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function scoreFoodMatch(food, rawQuery) {
  const q = normalizeText(rawQuery);
  if (!q) return 0;

  const fullName = normalizeText(food.name);
  const baseName = normalizeText(food.name.replace(/\s*\([^)]*\)/g, ''));
  const aliases = (food.aliases || []).map(normalizeText).filter(Boolean);
  const candidates = [baseName, fullName, ...aliases];

  // Tier 1: Exact name or exact alias match
  if (candidates.some((c) => c === q)) return 100;

  // Tier 2: Starts with query on name or alias
  if (candidates.some((c) => c.startsWith(q))) return 80;

  // Tier 3: Space/edge-bounded phrase match (supports both English & Malayalam)
  const phraseRe = new RegExp(`(?:^|\\s)${escapeRegex(q)}(?:$|\\s)`);
  if (candidates.some((c) => phraseRe.test(c))) return 65;

  // Tier 4: All tokens match across name + aliases
  const tokens = q.split(' ').filter(Boolean);
  const combined = `${fullName} ${aliases.join(' ')}`;
  if (tokens.length > 1 && tokens.every((t) => combined.includes(t))) return 50;

  // Tier 5: Substring match in name/aliases
  if (candidates.some((c) => c.includes(q))) return 35;

  // Tier 6: Category or region match
  if (normalizeText(food.category).includes(q) || normalizeText(food.region).includes(q)) return 15;

  return 0;
}

export function searchIndianFoods(query) {
  if (!query || query.trim().length < 1) return [];
  return indianFoodsDB
    .map((food) => ({ food, score: scoreFoodMatch(food, query) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.food.name.length - b.food.name.length;
    })
    .map((entry) => entry.food)
    .slice(0, 30);
}
