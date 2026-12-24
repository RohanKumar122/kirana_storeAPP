import { db, insert } from './index.js';
import { config } from '../config.js';
import { FEATURES } from '../services/common.js';
import { hashPassword } from '../services/auth.js';

// Seeding only ever ADDS what is missing (matched by name / slug), so it is safe on every start
// and tops up older databases when this list grows. It never changes or deletes existing rows.

const PLANS = [
  ['Starter', 0, 150, 100, ['upi_payment', 'barcode_scanner', 'custom_products', 'qr_poster', 'whatsapp']],
  ['Growth', 29900, 800, 600, ['upi_payment', 'barcode_scanner', 'custom_products', 'qr_poster', 'whatsapp', 'insights']],
  ['Pro', 69900, 5000, 100000, FEATURES],
];

// [category, hindi, shopType, icon]. Category names are unique; order = display order.
const CATEGORIES = [
  ['Atta, Rice & Dal', 'आटा, चावल, दाल', 'kirana', '🌾'],
  ['Oil & Ghee', 'तेल और घी', 'kirana', '🛢️'],
  ['Masala, Salt & Sugar', 'मसाले, नमक, चीनी', 'kirana', '🌶️'],
  ['Dairy & Bread', 'दूध और ब्रेड', 'kirana', '🥛'],
  ['Snacks & Biscuits', 'नाश्ता और बिस्कुट', 'kirana', '🍪'],
  ['Tea & Beverages', 'चाय और पेय', 'kirana', '☕'],
  ['Home & Personal Care', 'घर और निजी देखभाल', 'kirana', '🧼'],
  ['Vegetables', 'सब्ज़ियाँ', 'vegetable', '🥕'],
  ['Fruits', 'फल', 'fruit', '🍎'],
  // Added later. Keep appending so existing sort orders stay the same.
  ['Breakfast & Cereals', 'नाश्ते के अनाज', 'kirana', '🥣'],
  ['Dry Fruits & Nuts', 'सूखे मेवे', 'kirana', '🥜'],
  ['Pickles, Sauces & Spreads', 'अचार, सॉस, जैम', 'kirana', '🫙'],
  ['Cold Drinks & Juices', 'ठंडे पेय और जूस', 'kirana', '🧃'],
  ['Instant & Frozen Food', 'इंस्टेंट और फ्रोज़न', 'kirana', '🍜'],
  ['Chocolates & Candies', 'चॉकलेट और टॉफ़ी', 'kirana', '🍫'],
  ['Cleaning Essentials', 'सफ़ाई का सामान', 'kirana', '🧹'],
  ['Baby Care', 'शिशु देखभाल', 'kirana', '🍼'],
  ['Pooja Samagri', 'पूजा सामग्री', 'kirana', '🪔'],
  ['Leafy Greens', 'हरी पत्तेदार सब्ज़ियाँ', 'vegetable', '🥬'],
  ['Herbs & Seasonings', 'धनिया, मिर्च, अदरक', 'vegetable', '🌿'],
  ['Exotic Vegetables', 'विदेशी सब्ज़ियाँ', 'vegetable', '🥦'],
  ['Seasonal Fruits', 'मौसमी फल', 'fruit', '🥭'],
  ['Exotic Fruits', 'विदेशी फल', 'fruit', '🥝'],
  ['Fresh Milk', 'ताज़ा दूध', 'dairy', '🥛'],
  ['Curd, Paneer & Lassi', 'दही, पनीर, लस्सी', 'dairy', '🧀'],
  ['Ghee & Butter', 'घी और मक्खन', 'dairy', '🧈'],
  ['Indian Sweets', 'मिठाई', 'dairy', '🍬'],
  ['Namkeen & Farsan', 'नमकीन', 'dairy', '🥨'],
  ['Breads & Buns', 'ब्रेड और बन', 'bakery', '🍞'],
  ['Cakes & Pastries', 'केक और पेस्ट्री', 'bakery', '🎂'],
  ['Cookies & Rusk', 'कुकीज़ और रस्क', 'bakery', '🍪'],
  ['Puffs & Savouries', 'पफ़ और नमकीन', 'bakery', '🥐'],
];

// [category, name, hindi, unit, mrp ₹ (per kg when loose), loose?, icon]
// Generic names on purpose: sellers add brands and real barcodes by scanning.
// Order matters for the demo barcodes: only ever append.
const PRODUCTS = [
  ['Atta, Rice & Dal', 'Wheat Atta', 'गेहूं का आटा', '5 kg', 260, 0, '🌾'], ['Atta, Rice & Dal', 'Basmati Rice', 'बासमती चावल', 'per kg', 120, 1, '🍚'],
  ['Atta, Rice & Dal', 'Sona Masoori Rice', 'सोना मसूरी चावल', 'per kg', 70, 1, '🍚'], ['Atta, Rice & Dal', 'Toor Dal', 'तूर दाल', 'per kg', 170, 1, '🫘'],
  ['Atta, Rice & Dal', 'Moong Dal', 'मूंग दाल', 'per kg', 140, 1, '🫘'], ['Atta, Rice & Dal', 'Chana Dal', 'चना दाल', 'per kg', 110, 1, '🫘'],
  ['Atta, Rice & Dal', 'Besan', 'बेसन', '500 g', 65], ['Atta, Rice & Dal', 'Poha', 'पोहा', '500 g', 45],
  ['Oil & Ghee', 'Mustard Oil', 'सरसों का तेल', '1 L', 190], ['Oil & Ghee', 'Sunflower Oil', 'सूरजमुखी तेल', '1 L', 165, 0, '🌻'],
  ['Oil & Ghee', 'Desi Ghee', 'देसी घी', '500 ml', 360, 0, '🧈'],
  ['Masala, Salt & Sugar', 'Sugar', 'चीनी', 'per kg', 48, 1, '🍬'], ['Masala, Salt & Sugar', 'Iodised Salt', 'नमक', '1 kg', 28, 0, '🧂'],
  ['Masala, Salt & Sugar', 'Turmeric Powder', 'हल्दी पाउडर', '200 g', 70], ['Masala, Salt & Sugar', 'Red Chilli Powder', 'लाल मिर्च', '200 g', 90],
  ['Masala, Salt & Sugar', 'Garam Masala', 'गरम मसाला', '100 g', 85], ['Masala, Salt & Sugar', 'Jeera', 'जीरा', '100 g', 60],
  ['Dairy & Bread', 'Toned Milk', 'दूध', '500 ml', 30, 0, '🥛'], ['Dairy & Bread', 'Curd', 'दही', '400 g', 40, 0, '🥣'],
  ['Dairy & Bread', 'Paneer', 'पनीर', '200 g', 95, 0, '🧀'], ['Dairy & Bread', 'Bread', 'ब्रेड', '400 g', 45, 0, '🍞'],
  ['Dairy & Bread', 'Butter', 'मक्खन', '100 g', 62, 0, '🧈'],
  ['Snacks & Biscuits', 'Glucose Biscuits', 'ग्लूकोज़ बिस्कुट', '250 g', 30, 0, '🍪'], ['Snacks & Biscuits', 'Instant Noodles', 'नूडल्स', '280 g', 60, 0, '🍜'],
  ['Snacks & Biscuits', 'Namkeen Mixture', 'नमकीन', '400 g', 100, 0, '🥨'], ['Snacks & Biscuits', 'Rusk', 'रस्क', '300 g', 45, 0, '🍞'],
  ['Tea & Beverages', 'Tea Leaves', 'चाय पत्ती', '500 g', 260, 0, '🍵'], ['Tea & Beverages', 'Instant Coffee', 'कॉफ़ी', '50 g', 180, 0, '☕'],
  ['Tea & Beverages', 'Mango Drink', 'आम पेय', '600 ml', 40, 0, '🥭'],
  ['Home & Personal Care', 'Bath Soap', 'साबुन', '4 x 100 g', 160, 0, '🧼'], ['Home & Personal Care', 'Detergent Powder', 'डिटर्जेंट', '1 kg', 130, 0, '🧺'],
  ['Home & Personal Care', 'Toothpaste', 'टूथपेस्ट', '150 g', 99, 0, '🪥'], ['Home & Personal Care', 'Dishwash Bar', 'बर्तन साबुन', '300 g', 30, 0, '🧽'],
  ['Vegetables', 'Potato', 'आलू', 'per kg', 30, 1, '🥔'], ['Vegetables', 'Onion', 'प्याज़', 'per kg', 40, 1, '🧅'],
  ['Vegetables', 'Tomato', 'टमाटर', 'per kg', 50, 1, '🍅'], ['Vegetables', 'Cauliflower', 'फूलगोभी', 'per piece', 35, 0, '🥦'],
  ['Vegetables', 'Green Peas', 'हरी मटर', 'per kg', 60, 1, '🫛'], ['Vegetables', 'Carrot', 'गाजर', 'per kg', 45, 1, '🥕'],
  ['Vegetables', 'Spinach', 'पालक', '1 bunch', 20, 0, '🥬'],
  ['Fruits', 'Apple', 'सेब', 'per kg', 180, 1, '🍎'], ['Fruits', 'Banana', 'केला', '1 dozen', 60, 0, '🍌'],
  ['Fruits', 'Orange', 'संतरा', 'per kg', 90, 1, '🍊'], ['Fruits', 'Guava', 'अमरूद', 'per kg', 80, 1, '🍐'],
  ['Fruits', 'Pomegranate', 'अनार', 'per kg', 200, 1, '🔴'],

  // ---- added later (append only) ----
  ['Atta, Rice & Dal', 'Masoor Dal', 'मसूर दाल', 'per kg', 120, 1, '🫘'], ['Atta, Rice & Dal', 'Rajma', 'राजमा', '500 g', 95, 0, '🫘'],
  ['Atta, Rice & Dal', 'Kabuli Chana', 'काबुली चना', '500 g', 85, 0, '🫘'], ['Atta, Rice & Dal', 'Suji', 'सूजी', '500 g', 35],
  ['Oil & Ghee', 'Groundnut Oil', 'मूंगफली तेल', '1 L', 210, 0, '🥜'], ['Oil & Ghee', 'Refined Soyabean Oil', 'सोयाबीन तेल', '1 L', 150],
  ['Masala, Salt & Sugar', 'Coriander Powder', 'धनिया पाउडर', '200 g', 55], ['Masala, Salt & Sugar', 'Black Pepper', 'काली मिर्च', '50 g', 75, 0, '⚫'],
  ['Masala, Salt & Sugar', 'Jaggery', 'गुड़', 'per kg', 70, 1, '🟫'],
  ['Snacks & Biscuits', 'Potato Chips', 'आलू चिप्स', '90 g', 30, 0, '🥔'], ['Snacks & Biscuits', 'Cream Biscuits', 'क्रीम बिस्कुट', '150 g', 35, 0, '🍪'],
  ['Snacks & Biscuits', 'Bhujia', 'भुजिया', '400 g', 110, 0, '🥨'],
  ['Tea & Beverages', 'Green Tea', 'ग्रीन टी', '25 bags', 160, 0, '🍵'], ['Tea & Beverages', 'Health Drink Powder', 'हेल्थ ड्रिंक', '500 g', 250, 0, '🥤'],
  ['Home & Personal Care', 'Shampoo', 'शैम्पू', '340 ml', 220, 0, '🧴'], ['Home & Personal Care', 'Hair Oil', 'बालों का तेल', '200 ml', 110, 0, '🧴'],
  ['Home & Personal Care', 'Handwash', 'हैंडवॉश', '200 ml', 99, 0, '🧼'],
  ['Breakfast & Cereals', 'Corn Flakes', 'कॉर्न फ्लेक्स', '475 g', 190, 0, '🥣'], ['Breakfast & Cereals', 'Rolled Oats', 'ओट्स', '1 kg', 199, 0, '🥣'],
  ['Breakfast & Cereals', 'Muesli', 'म्यूसली', '500 g', 340, 0, '🥣'], ['Breakfast & Cereals', 'Vermicelli', 'सेवई', '400 g', 50, 0, '🍝'],
  ['Breakfast & Cereals', 'Honey', 'शहद', '250 g', 150, 0, '🍯'],
  ['Dry Fruits & Nuts', 'Almonds', 'बादाम', '250 g', 260, 0, '🌰'], ['Dry Fruits & Nuts', 'Cashews', 'काजू', '250 g', 300, 0, '🥜'],
  ['Dry Fruits & Nuts', 'Raisins', 'किशमिश', '250 g', 120, 0, '🍇'], ['Dry Fruits & Nuts', 'Peanuts', 'मूंगफली', 'per kg', 160, 1, '🥜'],
  ['Dry Fruits & Nuts', 'Makhana', 'मखाना', '100 g', 120, 0, '⚪'], ['Dry Fruits & Nuts', 'Walnuts', 'अखरोट', '250 g', 350, 0, '🌰'],
  ['Pickles, Sauces & Spreads', 'Mango Pickle', 'आम का अचार', '400 g', 140, 0, '🫙'], ['Pickles, Sauces & Spreads', 'Tomato Ketchup', 'टोमैटो केचप', '500 g', 120, 0, '🍅'],
  ['Pickles, Sauces & Spreads', 'Mixed Fruit Jam', 'जैम', '500 g', 170, 0, '🍓'], ['Pickles, Sauces & Spreads', 'Peanut Butter', 'पीनट बटर', '340 g', 190, 0, '🥜'],
  ['Pickles, Sauces & Spreads', 'Green Chutney', 'हरी चटनी', '200 g', 60, 0, '🌿'],
  ['Cold Drinks & Juices', 'Cola', 'कोल्ड ड्रिंक', '750 ml', 40, 0, '🥤'], ['Cold Drinks & Juices', 'Lemon Soda', 'नींबू सोडा', '750 ml', 40, 0, '🍋'],
  ['Cold Drinks & Juices', 'Orange Juice', 'संतरे का जूस', '1 L', 120, 0, '🧃'], ['Cold Drinks & Juices', 'Mineral Water', 'पानी की बोतल', '1 L', 20, 0, '💧'],
  ['Cold Drinks & Juices', 'Energy Drink', 'एनर्जी ड्रिंक', '250 ml', 125, 0, '⚡'],
  ['Instant & Frozen Food', 'Frozen Peas', 'फ्रोज़न मटर', '500 g', 95, 0, '🫛'], ['Instant & Frozen Food', 'Frozen Aloo Tikki', 'आलू टिक्की', '400 g', 140, 0, '🥔'],
  ['Instant & Frozen Food', 'Ready-to-eat Dal Makhani', 'दाल मखनी', '300 g', 110, 0, '🍛'], ['Instant & Frozen Food', 'Cup Noodles', 'कप नूडल्स', '70 g', 50, 0, '🍜'],
  ['Instant & Frozen Food', 'Vanilla Ice Cream', 'आइसक्रीम', '700 ml', 180, 0, '🍨'],
  ['Chocolates & Candies', 'Milk Chocolate', 'चॉकलेट', '50 g', 50, 0, '🍫'], ['Chocolates & Candies', 'Dark Chocolate', 'डार्क चॉकलेट', '100 g', 150, 0, '🍫'],
  ['Chocolates & Candies', 'Toffees', 'टॉफ़ी', 'pack of 50', 60, 0, '🍬'], ['Chocolates & Candies', 'Lollipops', 'लॉलीपॉप', 'pack of 10', 50, 0, '🍭'],
  ['Cleaning Essentials', 'Floor Cleaner', 'फ़र्श क्लीनर', '1 L', 199, 0, '🧴'], ['Cleaning Essentials', 'Toilet Cleaner', 'टॉयलेट क्लीनर', '500 ml', 99, 0, '🚽'],
  ['Cleaning Essentials', 'Garbage Bags', 'कूड़े की थैली', '30 bags', 90, 0, '🗑️'], ['Cleaning Essentials', 'Broom', 'झाड़ू', '1 piece', 120, 0, '🧹'],
  ['Cleaning Essentials', 'Mosquito Repellent', 'मच्छर भगाने वाला', '45 ml refill', 85, 0, '🦟'],
  ['Baby Care', 'Baby Diapers', 'डायपर', 'M, 20 pcs', 399, 0, '🍼'], ['Baby Care', 'Baby Wipes', 'बेबी वाइप्स', '72 pcs', 180, 0, '🧻'],
  ['Baby Care', 'Baby Soap', 'बेबी साबुन', '75 g', 65, 0, '🧼'], ['Baby Care', 'Baby Lotion', 'बेबी लोशन', '200 ml', 210, 0, '🧴'],
  ['Pooja Samagri', 'Agarbatti', 'अगरबत्ती', '100 sticks', 60, 0, '🪔'], ['Pooja Samagri', 'Camphor', 'कपूर', '50 g', 70, 0, '⚪'],
  ['Pooja Samagri', 'Cotton Wicks', 'रुई की बत्ती', '100 pcs', 30, 0, '🪔'], ['Pooja Samagri', 'Matchbox', 'माचिस', '10 boxes', 20, 0, '🔥'],
  ['Pooja Samagri', 'Ganga Jal', 'गंगाजल', '500 ml', 40, 0, '💧'],
  ['Vegetables', 'Brinjal', 'बैंगन', 'per kg', 40, 1, '🍆'], ['Vegetables', 'Lady Finger', 'भिंडी', 'per kg', 60, 1, '🫛'],
  ['Vegetables', 'Bottle Gourd', 'लौकी', 'per piece', 30, 0, '🥒'], ['Vegetables', 'Cucumber', 'खीरा', 'per kg', 40, 1, '🥒'],
  ['Vegetables', 'Cabbage', 'पत्ता गोभी', 'per piece', 30, 0, '🥬'], ['Vegetables', 'Bitter Gourd', 'करेला', 'per kg', 60, 1, '🥒'],
  ['Vegetables', 'Sweet Potato', 'शकरकंद', 'per kg', 50, 1, '🍠'], ['Vegetables', 'Pumpkin', 'कद्दू', 'per kg', 30, 1, '🎃'],
  ['Leafy Greens', 'Methi', 'मेथी', '1 bunch', 20, 0, '🥬'], ['Leafy Greens', 'Bathua', 'बथुआ', '1 bunch', 20, 0, '🥬'],
  ['Leafy Greens', 'Sarson Saag', 'सरसों का साग', '1 bunch', 25, 0, '🥬'], ['Leafy Greens', 'Spring Onion', 'हरा प्याज़', '1 bunch', 20, 0, '🧅'],
  ['Leafy Greens', 'Lettuce', 'लेट्यूस', '1 piece', 60, 0, '🥬'],
  ['Herbs & Seasonings', 'Coriander Leaves', 'हरा धनिया', '100 g', 15, 0, '🌿'], ['Herbs & Seasonings', 'Mint Leaves', 'पुदीना', '1 bunch', 15, 0, '🌿'],
  ['Herbs & Seasonings', 'Green Chilli', 'हरी मिर्च', '100 g', 10, 0, '🌶️'], ['Herbs & Seasonings', 'Ginger', 'अदरक', 'per kg', 120, 1, '🫚'],
  ['Herbs & Seasonings', 'Garlic', 'लहसुन', 'per kg', 160, 1, '🧄'], ['Herbs & Seasonings', 'Lemon', 'नींबू', '4 pcs', 20, 0, '🍋'],
  ['Herbs & Seasonings', 'Curry Leaves', 'करी पत्ता', '1 bunch', 10, 0, '🌿'],
  ['Exotic Vegetables', 'Broccoli', 'ब्रोकली', '1 piece', 80, 0, '🥦'], ['Exotic Vegetables', 'Red Capsicum', 'लाल शिमला मिर्च', 'per kg', 240, 1, '🫑'],
  ['Exotic Vegetables', 'Green Capsicum', 'शिमला मिर्च', 'per kg', 80, 1, '🫑'], ['Exotic Vegetables', 'Mushroom', 'मशरूम', '200 g', 50, 0, '🍄'],
  ['Exotic Vegetables', 'Baby Corn', 'बेबी कॉर्न', '200 g', 45, 0, '🌽'], ['Exotic Vegetables', 'Sweet Corn', 'स्वीट कॉर्न', '2 pcs', 40, 0, '🌽'],
  ['Exotic Vegetables', 'Zucchini', 'ज़ुकिनी', 'per kg', 160, 1, '🥒'],
  ['Fruits', 'Grapes', 'अंगूर', 'per kg', 120, 1, '🍇'], ['Fruits', 'Papaya', 'पपीता', 'per kg', 50, 1, '🍈'],
  ['Fruits', 'Pineapple', 'अनानास', '1 piece', 90, 0, '🍍'], ['Fruits', 'Coconut', 'नारियल', '1 piece', 40, 0, '🥥'],
  ['Fruits', 'Pear', 'नाशपाती', 'per kg', 140, 1, '🍐'], ['Fruits', 'Sweet Lime', 'मौसमी', 'per kg', 80, 1, '🍋'],
  ['Seasonal Fruits', 'Mango', 'आम', 'per kg', 120, 1, '🥭'], ['Seasonal Fruits', 'Watermelon', 'तरबूज़', 'per kg', 25, 1, '🍉'],
  ['Seasonal Fruits', 'Litchi', 'लीची', 'per kg', 160, 1, '🔴'], ['Seasonal Fruits', 'Muskmelon', 'खरबूज़ा', 'per kg', 50, 1, '🍈'],
  ['Seasonal Fruits', 'Chikoo', 'चीकू', 'per kg', 90, 1, '🟤'], ['Seasonal Fruits', 'Strawberry', 'स्ट्रॉबेरी', '200 g', 90, 0, '🍓'],
  ['Exotic Fruits', 'Kiwi', 'कीवी', '3 pcs', 90, 0, '🥝'], ['Exotic Fruits', 'Avocado', 'एवोकाडो', '1 piece', 150, 0, '🥑'],
  ['Exotic Fruits', 'Dragon Fruit', 'ड्रैगन फ्रूट', '1 piece', 110, 0, '🐉'], ['Exotic Fruits', 'Blueberries', 'ब्लूबेरी', '125 g', 280, 0, '🫐'],
  ['Exotic Fruits', 'Green Apple', 'हरा सेब', 'per kg', 280, 1, '🍏'],
  ['Fresh Milk', 'Full Cream Milk', 'फुल क्रीम दूध', '500 ml', 34, 0, '🥛'], ['Fresh Milk', 'Toned Milk Pouch', 'टोंड दूध', '500 ml', 28, 0, '🥛'],
  ['Fresh Milk', 'Loose Buffalo Milk', 'भैंस का दूध', '1 L', 70, 0, '🥛'], ['Fresh Milk', 'Cow Milk', 'गाय का दूध', '1 L', 60, 0, '🐄'],
  ['Fresh Milk', 'Flavoured Milk', 'फ्लेवर्ड दूध', '200 ml', 30, 0, '🍼'],
  ['Curd, Paneer & Lassi', 'Fresh Paneer', 'ताज़ा पनीर', 'per kg', 380, 1, '🧀'], ['Curd, Paneer & Lassi', 'Matka Dahi', 'मटका दही', '500 g', 60, 0, '🥣'],
  ['Curd, Paneer & Lassi', 'Sweet Lassi', 'मीठी लस्सी', '200 ml', 30, 0, '🥤'], ['Curd, Paneer & Lassi', 'Chaach', 'छाछ', '500 ml', 25, 0, '🥛'],
  ['Curd, Paneer & Lassi', 'Shrikhand', 'श्रीखंड', '200 g', 80, 0, '🍮'],
  ['Ghee & Butter', 'Cow Ghee', 'गाय का घी', '500 ml', 380, 0, '🧈'], ['Ghee & Butter', 'Buffalo Ghee', 'भैंस का घी', 'per kg', 640, 1, '🧈'],
  ['Ghee & Butter', 'White Butter', 'सफ़ेद मक्खन', '200 g', 120, 0, '🧈'], ['Ghee & Butter', 'Fresh Cream', 'मलाई', '200 g', 70, 0, '🥛'],
  ['Indian Sweets', 'Rasgulla', 'रसगुल्ला', 'per kg', 320, 1, '⚪'], ['Indian Sweets', 'Kaju Katli', 'काजू कतली', 'per kg', 1100, 1, '🔷'],
  ['Indian Sweets', 'Gulab Jamun', 'गुलाब जामुन', 'per kg', 340, 1, '🟤'], ['Indian Sweets', 'Peda', 'पेड़ा', 'per kg', 480, 1, '🟡'],
  ['Indian Sweets', 'Laddoo', 'लड्डू', 'per kg', 420, 1, '🟠'], ['Indian Sweets', 'Malai Gilori', 'मलाई गिलौरी', 'per piece', 30, 0, '🍬'],
  ['Namkeen & Farsan', 'Aloo Bhujia', 'आलू भुजिया', '400 g', 100, 0, '🥨'], ['Namkeen & Farsan', 'Mathri', 'मठरी', '250 g', 70, 0, '🥠'],
  ['Namkeen & Farsan', 'Samosa', 'समोसा', 'per piece', 15, 0, '🥟'], ['Namkeen & Farsan', 'Kachori', 'कचौड़ी', 'per piece', 15, 0, '🥟'],
  ['Breads & Buns', 'White Bread', 'सफ़ेद ब्रेड', '400 g', 40, 0, '🍞'], ['Breads & Buns', 'Brown Bread', 'ब्राउन ब्रेड', '400 g', 55, 0, '🍞'],
  ['Breads & Buns', 'Pav', 'पाव', '6 pcs', 35, 0, '🥯'], ['Breads & Buns', 'Burger Buns', 'बर्गर बन', '4 pcs', 40, 0, '🍔'],
  ['Breads & Buns', 'Garlic Bread', 'गार्लिक ब्रेड', '1 loaf', 90, 0, '🥖'],
  ['Cakes & Pastries', 'Chocolate Truffle Cake', 'चॉकलेट केक', '500 g', 550, 0, '🎂'], ['Cakes & Pastries', 'Black Forest Cake', 'ब्लैक फ़ॉरेस्ट केक', '500 g', 480, 0, '🎂'],
  ['Cakes & Pastries', 'Pineapple Pastry', 'पाइनएप्पल पेस्ट्री', '1 piece', 70, 0, '🍰'], ['Cakes & Pastries', 'Chocolate Pastry', 'चॉकलेट पेस्ट्री', '1 piece', 80, 0, '🍰'],
  ['Cakes & Pastries', 'Cupcakes', 'कपकेक', '4 pcs', 160, 0, '🧁'], ['Cakes & Pastries', 'Plum Cake', 'प्लम केक', '400 g', 250, 0, '🍰'],
  ['Cookies & Rusk', 'Butter Cookies', 'बटर कुकीज़', '400 g', 220, 0, '🍪'], ['Cookies & Rusk', 'Atta Biscuits', 'आटा बिस्कुट', '400 g', 160, 0, '🍪'],
  ['Cookies & Rusk', 'Cake Rusk', 'केक रस्क', '300 g', 120, 0, '🍞'], ['Cookies & Rusk', 'Nan Khatai', 'नान खटाई', '400 g', 200, 0, '🍪'],
  ['Puffs & Savouries', 'Veg Puff', 'वेज पफ़', '1 piece', 25, 0, '🥐'], ['Puffs & Savouries', 'Paneer Puff', 'पनीर पफ़', '1 piece', 35, 0, '🥐'],
  ['Puffs & Savouries', 'Veg Sandwich', 'वेज सैंडविच', '1 piece', 50, 0, '🥪'], ['Puffs & Savouries', 'Pizza Slice', 'पिज़्ज़ा स्लाइस', '1 piece', 70, 0, '🍕'],
  ['Puffs & Savouries', 'Croissant', 'क्रोइसां', '1 piece', 60, 0, '🥐'],
];

// Made-up EAN-13 codes in the 200… range reserved for in-store use.
export function demoBarcode(n) {
  const body = `200${String(n).padStart(9, '0')}`;
  const sum = [...body].reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0);
  return body + ((10 - (sum % 10)) % 10);
}

const SHOPS = [
  { seller: ['Ramesh Gupta', 'ramesh@demo.local', '9000000011'], plan: 'Pro', name: 'Gupta Kirana Store', slug: 'gupta-kirana', type: 'kirana', area: 'Lanka', delivery: true },
  { seller: ['Sunita Devi', 'sunita@demo.local', '9000000012'], plan: 'Growth', name: 'Maa Annapurna Provision', slug: 'annapurna-provision', type: 'kirana', area: 'Sigra', delivery: false },
  { seller: ['Salim Ansari', 'salim@demo.local', '9000000013'], plan: 'Starter', name: 'Taza Sabzi Corner', slug: 'taza-sabzi', type: 'vegetable', area: 'Assi', delivery: false },
  { seller: ['Meena Yadav', 'meena@demo.local', '9000000014'], plan: 'Starter', name: 'Fresh Fruit House', slug: 'fresh-fruit-house', type: 'fruit', area: 'Bhelupur', delivery: false },
  // Added later. Existing databases get these on the next start (demo mode only).
  { seller: ['Anil Sharma', 'anil@demo.local', '9000000015'], plan: 'Growth', name: 'Sharma General Store', slug: 'sharma-general-store', type: 'kirana', area: 'Godowlia', delivery: false, hours: ['08:00', '21:30'], tagline: 'Everything for your home since 1992' },
  { seller: ['Kavita Singh', 'kavita@demo.local', '9000000016'], plan: 'Starter', name: 'Shree Ram Kirana Bhandar', slug: 'shree-ram-kirana', type: 'kirana', area: 'Durgakund', delivery: false, hours: ['06:30', '23:00'], tagline: 'Open early, close late' },
  { seller: ['Rajesh Maurya', 'rajesh@demo.local', '9000000017'], plan: 'Pro', name: 'Hari Bhari Sabzi Mandi', slug: 'hari-bhari-sabzi', type: 'vegetable', area: 'Lanka', delivery: true, hours: ['06:00', '21:00'], tagline: 'Farm fresh every morning' },
  { seller: ['Pooja Patel', 'pooja@demo.local', '9000000018'], plan: 'Starter', name: 'Kisan Fresh Vegetables', slug: 'kisan-fresh', type: 'vegetable', area: 'Sigra', delivery: false, hours: ['07:00', '20:00'], tagline: 'Straight from local farms' },
  { seller: ['Imran Qureshi', 'imran@demo.local', '9000000019'], plan: 'Growth', name: 'Mausami Phal Bhandar', slug: 'mausami-phal', type: 'fruit', area: 'Assi', delivery: false, hours: ['08:00', '22:00'], tagline: 'Seasonal and exotic fruits' },
  { seller: ['Gopal Yadav', 'gopal@demo.local', '9000000020'], plan: 'Pro', name: 'Banaras Dairy & Sweets', slug: 'banaras-dairy', type: 'dairy', area: 'Godowlia', delivery: true, hours: ['05:30', '22:00'], tagline: 'Pure milk, fresh mithai daily' },
  { seller: ['Shyam Lal', 'shyam@demo.local', '9000000021'], plan: 'Starter', name: 'Gwala Doodh Dairy', slug: 'gwala-dairy', type: 'dairy', area: 'Lanka', delivery: false, hours: ['05:00', '21:00'], tagline: 'Cow and buffalo milk' },
  { seller: ['Neha Agarwal', 'neha@demo.local', '9000000022'], plan: 'Pro', name: 'Royal Bakers', slug: 'royal-bakers', type: 'bakery', area: 'Lanka', delivery: true, hours: ['08:00', '22:30'], tagline: 'Cakes made to order' },
  { seller: ['Arjun Mehta', 'arjun@demo.local', '9000000023'], plan: 'Growth', name: 'Cake Corner', slug: 'cake-corner', type: 'bakery', area: 'Mahmoorganj', delivery: false, hours: ['10:00', '22:00'], tagline: 'Fresh pastries and puffs', closed: true },
];

async function seedBasics() {
  if (!(await db('plans').first())) {
    await db('plans').insert(PLANS.map(([name, price_paise, product_limit, monthly_order_limit, f]) => ({
      name, price_paise, product_limit, monthly_order_limit, features: JSON.stringify(f),
    })));
  }
  const have = new Set((await db('categories').select('name')).map((c) => c.name));
  const missing = CATEGORIES.map(([name, name_hi, shop_type, icon], sort) => ({ name, name_hi, shop_type, icon, sort }))
    .filter((c) => !have.has(c.name));
  if (missing.length) await db('categories').insert(missing);
}

async function seedCatalogue() {
  const cats = new Map((await db('categories').select('id', 'name', 'shop_type')).map((c) => [c.name, c]));
  const existing = await db('products').select('id', 'name', 'category_id', 'icon', 'barcode');
  const key = (name, categoryId) => `${categoryId}|${name.toLowerCase()}`;
  const byKey = new Map(existing.map((p) => [key(p.name, p.category_id), p]));
  const usedBarcodes = new Set(existing.map((p) => p.barcode).filter(Boolean));
  const now = Date.now();
  const rows = [];
  for (const [i, [category, name, name_hi, unit_label, mrp, loose, icon]] of PRODUCTS.entries()) {
    const cat = cats.get(category);
    if (!cat) continue;
    const found = byKey.get(key(name, cat.id));
    if (found) {
      // Older databases: give seeded products their own emoji.
      if (!found.icon && icon) await db('products').where({ id: found.id }).update({ icon });
      continue;
    }
    const code = demoBarcode(i + 1);
    rows.push({
      category_id: cat.id, name, name_hi, unit_label, icon: icon || null,
      sold_by: loose ? 'weight' : 'unit',
      barcode: loose || cat.shop_type !== 'kirana' || usedBarcodes.has(code) ? null : code,
      mrp_paise: mrp * 100,
      created_at: now,
    });
  }
  for (let i = 0; i < rows.length; i += 100) await db('products').insert(rows.slice(i, i + 100));
}

export async function seed() {
  await seedBasics();
  await seedCatalogue();
  if (!config.seedDemo) return;
  // Demo shops are only added to an empty install, or one that already runs the demo shops.
  // A real installation (sellers but no demo sellers) is never touched.
  const sellers = await db('sellers').select('email');
  if (sellers.length && !sellers.some((s) => s.email.endsWith('@demo.local'))) return;
  if (config.demoPassword.length < 8) throw new Error('SEED_DEMO=true needs DEMO_PASSWORD (8+ characters) in .env');
  const added = await seedDemo(new Set(sellers.map((s) => s.email)));
  if (added) console.log(`Demo shops added: ${added}.`);
}

async function seedDemo(haveEmails) {
  const hash = await hashPassword(config.demoPassword);
  const plans = await db('plans');
  // Only the built-in catalogue: products that sellers added themselves stay with their own shop.
  const catalogue = new Set(PRODUCTS.map(([category, name]) => `${category}|${name}`));
  const products = (await db('products as p').join('categories as c', 'c.id', 'p.category_id')
    .select('p.id', 'p.name', 'p.mrp_paise', 'p.sold_by', 'c.shop_type', 'c.name as category').where('p.status', 'approved').orderBy('p.id'))
    .filter((p) => catalogue.has(`${p.category}|${p.name}`));
  const now = Date.now();
  let added = 0;

  await db.transaction(async (trx) => {
    const slugs = new Set((await trx('shops').select('slug')).map((s) => s.slug));
    for (const [n, s] of SHOPS.entries()) {
      const [name, mail, mobile] = s.seller;
      if (haveEmails.has(mail) || slugs.has(s.slug)) continue;
      const plan = plans.find((p) => p.name === s.plan);
      const sellerId = await insert(trx, 'sellers', {
        name, email: mail, phone: mobile, password_hash: hash, must_change_password: false,
        plan_id: plan.id, product_limit: plan.product_limit, features: plan.features,
        plan_expires_at: now + 30 * 86400_000, created_at: now + n,
      });
      const [open, close] = s.hours || ['07:00', '22:00'];
      await insert(trx, 'shops', {
        seller_id: sellerId, name: s.name, slug: s.slug, type: s.type,
        tagline: s.tagline || 'Order online, skip the queue', address: `Near main market, ${s.area}`,
        area: s.area, city: 'Varanasi', pincode: '221005', phone: mobile, whatsapp: mobile,
        upi_id: n === 0 || plan.name !== 'Starter' ? `${s.slug.replace(/-/g, '')}@upi` : null, delivery_enabled: s.delivery,
        delivery_fee_paise: s.delivery ? 2000 : 0, free_delivery_above_paise: s.delivery ? 50000 : 0,
        open_time: open, close_time: close, is_open: !s.closed, created_at: now + n,
      });
      added += 1;
    }

    // Every demo shop lists the whole built-in catalogue for its type (new products included).
    const demoShops = await trx('shops as s').join('sellers as se', 'se.id', 's.seller_id')
      .whereIn('s.slug', SHOPS.map((s) => s.slug)).where('se.email', 'like', '%@demo.local').select('s.id', 's.slug', 's.type');
    for (const shop of demoShops) {
      const n = SHOPS.findIndex((s) => s.slug === shop.slug);
      const listed = new Set((await trx('shop_products').where({ shop_id: shop.id }).select('product_id')).map((r) => r.product_id));
      const rows = products.filter((p) => p.shop_type === shop.type && !listed.has(p.id)).map((p) => ({
        shop_id: shop.id, product_id: p.id, mrp_paise: p.mrp_paise,
        price_paise: Math.round((p.mrp_paise * (0.97 - (n % 5) * 0.01)) / 100) * 100,
        stock_qty: p.sold_by === 'weight' ? 50_000 : (p.id + n) % 23 === 0 ? 0 : (p.id + n) % 9 === 4 ? 4 : 40,
        low_stock_at: p.sold_by === 'weight' ? 2000 : 5, updated_at: now,
      }));
      for (let i = 0; i < rows.length; i += 100) await trx('shop_products').insert(rows.slice(i, i + 100));
    }

    if (!(await trx('customers').where({ phone: '9000000001' }).first())) {
      await trx('customers').insert({ name: 'Demo Customer', phone: '9000000001', password_hash: hash, address: 'Lanka, Varanasi', created_at: now });
    }
  });
  return added;
}
