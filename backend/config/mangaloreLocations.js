const MANGALORE_LOCALITIES = [
  { name: 'Hampankatta', city: 'Mangalore', state: 'Karnataka', pincode: '575001', latitude: 12.8698, longitude: 74.8430 },
  { name: 'Kadri', city: 'Mangalore', state: 'Karnataka', pincode: '575002', latitude: 12.8897, longitude: 74.8560 },
  { name: 'Bejai', city: 'Mangalore', state: 'Karnataka', pincode: '575004', latitude: 12.8872, longitude: 74.8414 },
  { name: 'Kankanady', city: 'Mangalore', state: 'Karnataka', pincode: '575002', latitude: 12.8672, longitude: 74.8576 },
  { name: 'Bendoor', city: 'Mangalore', state: 'Karnataka', pincode: '575002', latitude: 12.8744, longitude: 74.8559 },
  { name: 'Balmatta', city: 'Mangalore', state: 'Karnataka', pincode: '575001', latitude: 12.8712, longitude: 74.8511 },
  { name: 'Falnir', city: 'Mangalore', state: 'Karnataka', pincode: '575001', latitude: 12.8634, longitude: 74.8482 },
  { name: 'Urwa', city: 'Mangalore', state: 'Karnataka', pincode: '575006', latitude: 12.8935, longitude: 74.8327 },
  { name: 'Derebail', city: 'Mangalore', state: 'Karnataka', pincode: '575006', latitude: 12.9056, longitude: 74.8364 },
  { name: 'Pandeshwar', city: 'Mangalore', state: 'Karnataka', pincode: '575001', latitude: 12.8617, longitude: 74.8407 },
  { name: 'Surathkal', city: 'Mangalore', state: 'Karnataka', pincode: '575014', latitude: 12.9896, longitude: 74.7988 },
  { name: 'Kottara', city: 'Mangalore', state: 'Karnataka', pincode: '575006', latitude: 12.9011, longitude: 74.8315 },
  { name: 'Kuloor', city: 'Mangalore', state: 'Karnataka', pincode: '575013', latitude: 12.9277, longitude: 74.8257 },
  { name: 'Ullal', city: 'Mangalore', state: 'Karnataka', pincode: '575020', latitude: 12.8058, longitude: 74.8559 },
  { name: 'Thokkottu', city: 'Mangalore', state: 'Karnataka', pincode: '575017', latitude: 12.8152, longitude: 74.8636 }
];

const DISCOVERY_CATEGORIES = [
  { name: 'Restaurants', slug: 'restaurants', description: 'Coastal dining, family restaurants, and eateries' },
  { name: 'Cafes', slug: 'cafes', description: 'Coffee shops, bakeries, and dessert parlours' },
  { name: 'Grocery', slug: 'grocery', description: 'Supermarkets, fresh produce, and organic stores' },
  { name: 'Shopping', slug: 'shopping', description: 'Apparel, boutiques, electronics, and retail' },
  { name: 'Salons', slug: 'salons', description: 'Hair studios, grooming, and beauty spas' },
  { name: 'Hospitals', slug: 'hospitals', description: 'Hospitals, clinics, diagnostics, and pharmacies' },
  { name: 'Education', slug: 'education', description: 'Coaching centers, libraries, and skill academies' },
  { name: 'Automotive', slug: 'automotive', description: 'Car and bike service centers, tires, and detailing' },
  { name: 'Home Services', slug: 'home-services', description: 'Plumbing, electrical, AC servicing, and repairs' },
  { name: 'Fitness', slug: 'fitness', description: 'Gyms, yoga studios, and sports training' },
  { name: 'Technology', slug: 'technology', description: 'Computer repair, IT support, and mobile service' }
];

const MANGALORE_BUSINESSES = [
  {
    name: 'Karavali Spice Kitchen',
    category: 'Restaurants',
    locality: 'Hampankatta',
    location: 'Hampankatta, Mangalore',
    city: 'Mangalore',
    state: 'Karnataka',
    pincode: '575001',
    address: 'KS Rao Road, Near Clock Tower, Hampankatta, Mangalore, Karnataka 575001',
    latitude: 12.8704,
    longitude: 74.8428,
    contact_number: '+91 824 242 5100',
    email: 'hello@karavalispice.in',
    website: 'https://karavalispice.in',
    opening_hours: 'Mon - Sun: 11:00 AM - 11:00 PM',
    description: 'Authentic Mangalorean coastal cuisine serving ghee roast, neer dosa, and fresh seafood platters in the heart of Hampankatta.',
    services_offered: 'Dine-in, Takeaway, Family Meals, Coastal Catering',
    upi_id: 'karavalispice@okaxis',
    is_featured: 1,
    is_verified: 1,
    verification_status: 'approved',
    avg_rating: 4.8,
    review_count: 18,
    view_count: 210
  },
  {
    name: 'Pabbas & Bean Brew House',
    category: 'Cafes',
    locality: 'Balmatta',
    location: 'Balmatta, Mangalore',
    city: 'Mangalore',
    state: 'Karnataka',
    pincode: '575001',
    address: 'Balmatta Road, Opp. Collector Gate, Balmatta, Mangalore, Karnataka 575001',
    latitude: 12.8716,
    longitude: 74.8515,
    contact_number: '+91 824 244 8210',
    email: 'brew@beanbalmatta.in',
    website: 'https://beanbalmatta.in',
    opening_hours: 'Mon - Sun: 7:30 AM - 10:30 PM',
    description: 'Specialty Coorg estate coffee roastery, artisan cold brews, and sunlit student workspace in Balmatta.',
    services_offered: 'Espresso Bar, Artisanal Pastries, Wi-Fi Workspace',
    upi_id: 'beanbalmatta@okicici',
    is_featured: 1,
    is_verified: 1,
    verification_status: 'approved',
    avg_rating: 4.7,
    review_count: 14,
    view_count: 165
  },
  {
    name: 'Kadri Fresh Harvest Mart',
    category: 'Grocery',
    locality: 'Kadri',
    location: 'Kadri, Mangalore',
    city: 'Mangalore',
    state: 'Karnataka',
    pincode: '575002',
    address: 'Kadri Temple Road, Mallikatta, Kadri, Mangalore, Karnataka 575002',
    latitude: 12.8892,
    longitude: 74.8554,
    contact_number: '+91 824 221 9340',
    email: 'orders@kadrifresh.in',
    opening_hours: 'Mon - Sun: 6:30 AM - 9:30 PM',
    description: 'Daily neighborhood supermarket stocking farm-fresh produce, coastal spices, organic staples, and dairy.',
    services_offered: 'Fresh Vegetables, Organic Staples, Same-Day Local Delivery',
    upi_id: 'kadrifresh@oksbi',
    is_featured: 0,
    is_verified: 1,
    verification_status: 'approved',
    avg_rating: 4.5,
    review_count: 9,
    view_count: 112
  },
  {
    name: 'Bejai Central Galleria',
    category: 'Shopping',
    locality: 'Bejai',
    location: 'Bejai, Mangalore',
    city: 'Mangalore',
    state: 'Karnataka',
    pincode: '575004',
    address: 'Bejai Main Road, Near KSRTC Bus Stand, Bejai, Mangalore, Karnataka 575004',
    latitude: 12.8878,
    longitude: 74.8419,
    contact_number: '+91 824 221 4402',
    email: 'care@bejaigalleria.in',
    opening_hours: 'Mon - Sun: 10:00 AM - 9:30 PM',
    description: 'Curated lifestyle store offering everyday apparel, handloom fabrics, footwear, and gift hampers.',
    services_offered: 'Men & Women Apparel, Alterations, Festive Gift Boxes',
    upi_id: 'bejaigalleria@okhdfcbank',
    is_featured: 0,
    is_verified: 1,
    verification_status: 'approved',
    avg_rating: 4.4,
    review_count: 7,
    view_count: 95
  },
  {
    name: 'Aura Studio & Salon',
    category: 'Salons',
    locality: 'Falnir',
    location: 'Falnir, Mangalore',
    city: 'Mangalore',
    state: 'Karnataka',
    pincode: '575001',
    address: 'Falnir Road, Near Unity Circle, Falnir, Mangalore, Karnataka 575001',
    latitude: 12.8639,
    longitude: 74.8487,
    contact_number: '+91 98455 11209',
    email: 'book@aurafalnir.in',
    opening_hours: 'Tue - Sun: 9:30 AM - 8:30 PM',
    description: 'Unisex hair styling, keratin care, and skin wellness studio with certified stylists in Falnir.',
    services_offered: 'Haircuts & Styling, Hair Spa, Bridal Makeup, Grooming',
    upi_id: 'aurafalnir@okaxis',
    is_featured: 0,
    is_verified: 1,
    verification_status: 'approved',
    avg_rating: 4.6,
    review_count: 11,
    view_count: 104
  },
  {
    name: 'Kankanady Care Multispecialty Clinic',
    category: 'Hospitals',
    locality: 'Kankanady',
    location: 'Kankanady, Mangalore',
    city: 'Mangalore',
    state: 'Karnataka',
    pincode: '575002',
    address: 'Father Muller Road, Kankanady, Mangalore, Karnataka 575002',
    latitude: 12.8675,
    longitude: 74.8581,
    contact_number: '+91 824 243 7700',
    email: 'appointments@kankanadycare.in',
    opening_hours: 'Mon - Sun: 24 Hours',
    description: '24/7 outpatient clinic, diagnostic laboratory, dental unit, and pharmacy serving Kankanady residents.',
    services_offered: 'General Medicine, Lab Diagnostics, Pharmacy, Emergency Care',
    upi_id: 'kankanadycare@oksbi',
    is_featured: 1,
    is_verified: 1,
    verification_status: 'approved',
    avg_rating: 4.9,
    review_count: 22,
    view_count: 240
  },
  {
    name: 'Surathkal STEM & Coding Academy',
    category: 'Education',
    locality: 'Surathkal',
    location: 'Surathkal, Mangalore',
    city: 'Mangalore',
    state: 'Karnataka',
    pincode: '575014',
    address: 'NH-66 Main Road, Near NITK Campus, Surathkal, Mangalore, Karnataka 575014',
    latitude: 12.9901,
    longitude: 74.7982,
    contact_number: '+91 97411 88203',
    email: 'admissions@surathkalstem.in',
    opening_hours: 'Mon - Sat: 8:30 AM - 7:30 PM',
    description: 'Practical coding bootcamps, robotics labs, and engineering entrance coaching near NITK Surathkal.',
    services_offered: 'Full-Stack Coding, Robotics Workshops, Math & Physics Tutoring',
    upi_id: 'surathkalstem@okicici',
    is_featured: 0,
    is_verified: 1,
    verification_status: 'approved',
    avg_rating: 4.8,
    review_count: 15,
    view_count: 138
  },
  {
    name: 'Kottara Wheel & Auto Garage',
    category: 'Automotive',
    locality: 'Kottara',
    location: 'Kottara, Mangalore',
    city: 'Mangalore',
    state: 'Karnataka',
    pincode: '575006',
    address: 'NH-66, Kottara Chowki Junction, Kottara, Mangalore, Karnataka 575006',
    latitude: 12.9016,
    longitude: 74.8321,
    contact_number: '+91 99004 55120',
    email: 'service@kottaraauto.in',
    opening_hours: 'Mon - Sat: 8:30 AM - 7:00 PM',
    description: 'Multi-brand car and two-wheeler periodic servicing, 3D wheel alignment, and roadside assistance at Kottara Chowki.',
    services_offered: 'Periodic Car Service, Wheel Alignment, Battery & AC Check',
    upi_id: 'kottaraauto@okaxis',
    is_featured: 0,
    is_verified: 1,
    verification_status: 'approved',
    avg_rating: 4.5,
    review_count: 8,
    view_count: 87
  },
  {
    name: 'Urwa Rapid Home Fixers',
    category: 'Home Services',
    locality: 'Urwa',
    location: 'Urwa, Mangalore',
    city: 'Mangalore',
    state: 'Karnataka',
    pincode: '575006',
    address: 'Chilimbi Main Road, Near Urwa Market, Urwa, Mangalore, Karnataka 575006',
    latitude: 12.8939,
    longitude: 74.8332,
    contact_number: '+91 98452 77310',
    email: 'dispatch@urwafix.in',
    opening_hours: 'Mon - Sat: 8:00 AM - 8:00 PM',
    description: 'Same-day electrician, plumbing, inverter, and split-AC repair technicians across Urwa and Derebail.',
    services_offered: 'Electrical Wiring, Plumbing Leaks, AC Jet Wash, Carpentry',
    upi_id: 'urwafix@okicici',
    is_featured: 0,
    is_verified: 1,
    verification_status: 'approved',
    avg_rating: 4.6,
    review_count: 10,
    view_count: 99
  },
  {
    name: 'Derebail Pulse Fitness & Yoga',
    category: 'Fitness',
    locality: 'Derebail',
    location: 'Derebail, Mangalore',
    city: 'Mangalore',
    state: 'Karnataka',
    pincode: '575006',
    address: 'Konchady Cross Road, Derebail, Mangalore, Karnataka 575006',
    latitude: 12.9059,
    longitude: 74.8369,
    contact_number: '+91 96115 34092',
    email: 'train@derebailpulse.in',
    opening_hours: 'Mon - Sun: 5:30 AM - 9:30 PM',
    description: 'Modern strength gym, functional training zone, and morning Ashtanga yoga batches in Derebail.',
    services_offered: 'Strength Training, Personal Coaching, Morning Yoga',
    upi_id: 'derebailpulse@oksbi',
    is_featured: 0,
    is_verified: 1,
    verification_status: 'approved',
    avg_rating: 4.7,
    review_count: 12,
    view_count: 120
  },
  {
    name: 'Thokkottu ByteCare Tech Lab',
    category: 'Technology',
    locality: 'Thokkottu',
    location: 'Thokkottu, Mangalore',
    city: 'Mangalore',
    state: 'Karnataka',
    pincode: '575017',
    address: 'Opp. Thokkottu Junction, NH-66, Thokkottu, Mangalore, Karnataka 575017',
    latitude: 12.8155,
    longitude: 74.8639,
    contact_number: '+91 99807 62311',
    email: 'support@bytecarethokkottu.in',
    opening_hours: 'Mon - Sat: 9:30 AM - 8:30 PM',
    description: 'Laptop motherboard diagnostics, SSD/RAM upgrades, mobile screen replacement, and data recovery in Thokkottu.',
    services_offered: 'Laptop Repair, Phone Screen Repair, Data Recovery, Networking',
    upi_id: 'bytecare@okhdfcbank',
    is_featured: 0,
    is_verified: 1,
    verification_status: 'approved',
    avg_rating: 4.6,
    review_count: 6,
    view_count: 74
  },
  {
    name: 'Ullal Sea Breeze Cafe & Grill',
    category: 'Restaurants',
    locality: 'Ullal',
    location: 'Ullal, Mangalore',
    city: 'Mangalore',
    state: 'Karnataka',
    pincode: '575020',
    address: 'Someshwara Beach Road, Ullal, Mangalore, Karnataka 575020',
    latitude: 12.8062,
    longitude: 74.8554,
    contact_number: '+91 824 246 8901',
    email: 'dine@seabreezeullal.in',
    opening_hours: 'Mon - Sun: 11:30 AM - 10:30 PM',
    description: 'Beachside grill and family restaurant near Ullal Beach offering fresh catch specials and evening mocktails.',
    services_offered: 'Beachside Dining, Seafood Grill, Group Reservations',
    upi_id: 'seabreezeullal@okaxis',
    is_featured: 1,
    is_verified: 1,
    verification_status: 'approved',
    avg_rating: 4.7,
    review_count: 16,
    view_count: 185
  },
  {
    name: 'Bendoor Bakehouse & Roasters',
    category: 'Cafes',
    locality: 'Bendoor',
    location: 'Bendoor, Mangalore',
    city: 'Mangalore',
    state: 'Karnataka',
    pincode: '575002',
    address: 'Bendoorwell Main Road, Bendoor, Mangalore, Karnataka 575002',
    latitude: 12.8748,
    longitude: 74.8562,
    contact_number: '+91 824 222 3190',
    email: 'hello@bendoorbakehouse.in',
    opening_hours: 'Mon - Sun: 8:00 AM - 10:00 PM',
    description: 'Neighborhood artisan bakery and coffee bar in Bendoorwell known for sourdough loaves and cold brew.',
    services_offered: 'Fresh Bakery, Custom Cakes, Specialty Coffee',
    upi_id: 'bendoorbake@okaxis',
    is_featured: 0,
    is_verified: 1,
    verification_status: 'approved',
    avg_rating: 4.7,
    review_count: 9,
    view_count: 92
  },
  {
    name: 'Pandeshwar Hardware & Electricals',
    category: 'Home Services',
    locality: 'Pandeshwar',
    location: 'Pandeshwar, Mangalore',
    city: 'Mangalore',
    state: 'Karnataka',
    pincode: '575001',
    address: 'Old Kent Road, Near Rosario Church, Pandeshwar, Mangalore, Karnataka 575001',
    latitude: 12.8621,
    longitude: 74.8411,
    contact_number: '+91 824 242 9812',
    email: 'service@pandeshwarhardware.in',
    opening_hours: 'Mon - Sat: 9:00 AM - 8:00 PM',
    description: 'Trusted electrical supplies, plumbing fittings, and certified technician dispatch in Pandeshwar.',
    services_offered: 'Electrical Repairs, Plumbing Fittings, Home Maintenance',
    upi_id: 'pandeshwarhw@okicici',
    is_featured: 0,
    is_verified: 1,
    verification_status: 'approved',
    avg_rating: 4.5,
    review_count: 8,
    view_count: 78
  },
  {
    name: 'Kuloor Coastal Auto & Tyres',
    category: 'Automotive',
    locality: 'Kuloor',
    location: 'Kuloor, Mangalore',
    city: 'Mangalore',
    state: 'Karnataka',
    pincode: '575013',
    address: 'NH-66 Highway Service Road, Kuloor, Mangalore, Karnataka 575013',
    latitude: 12.9281,
    longitude: 74.8260,
    contact_number: '+91 98451 67230',
    email: 'care@kuloorauto.in',
    opening_hours: 'Mon - Sat: 8:30 AM - 7:30 PM',
    description: 'Highway car servicing, wheel balancing, tyre replacement, and quick diagnostics near Kuloor bridge.',
    services_offered: 'Wheel Balancing, Tyre Care, Express Car Service',
    upi_id: 'kuloorauto@oksbi',
    is_featured: 0,
    is_verified: 1,
    verification_status: 'approved',
    avg_rating: 4.6,
    review_count: 7,
    view_count: 68
  }
];

function findLocalityByName(query) {
  if (!query) return null;
  const q = String(query).trim().toLowerCase();
  return (
    MANGALORE_LOCALITIES.find(
      (loc) => loc.name.toLowerCase() === q || loc.pincode === q || `${loc.name}, ${loc.city}`.toLowerCase() === q
    ) || null
  );
}

function parseTimeToMinutes(str) {
  const match = String(str || '').trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (!match) return null;
  let hours = Number(match[1]);
  const mins = Number(match[2] || 0);
  const mer = match[3].toUpperCase();
  if (mer === 'PM' && hours !== 12) hours += 12;
  if (mer === 'AM' && hours === 12) hours = 0;
  return hours * 60 + mins;
}

const DAY_INDEX = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

function isDayWithinRange(dayToken, currentDayIdx) {
  const clean = String(dayToken || '').trim().toLowerCase();
  if (!clean) return true;
  const parts = clean.split('-').map((p) => p.trim().slice(0, 3));
  if (parts.length === 1) {
    return DAY_INDEX[parts[0]] === undefined ? true : DAY_INDEX[parts[0]] === currentDayIdx;
  }
  const start = DAY_INDEX[parts[0]];
  const end = DAY_INDEX[parts[1]];
  if (start === undefined || end === undefined) return true;
  if (start <= end) return currentDayIdx >= start && currentDayIdx <= end;
  return currentDayIdx >= start || currentDayIdx <= end;
}

function computeOpeningStatus(openingHours, now = new Date()) {
  const raw = String(openingHours || '').trim();
  if (!raw) return { is_open: null, opening_status: 'Hours not listed' };
  if (/24\s*hours/i.test(raw)) return { is_open: true, opening_status: 'Open 24 Hours' };

  const colonIdx = raw.indexOf(':');
  let dayPart = '';
  let timePart = raw;
  if (colonIdx > 0 && /^(mon|tue|wed|thu|fri|sat|sun)/i.test(raw)) {
    dayPart = raw.slice(0, colonIdx).trim();
    timePart = raw.slice(colonIdx + 1).trim();
  }

  if (dayPart && !isDayWithinRange(dayPart, now.getDay())) {
    return { is_open: false, opening_status: 'Closed Today' };
  }

  const timeRange = timePart.split(/\s*[-–]\s*/);
  if (timeRange.length !== 2) {
    return { is_open: null, opening_status: raw };
  }

  const startMins = parseTimeToMinutes(timeRange[0]);
  const endMins = parseTimeToMinutes(timeRange[1]);
  if (startMins === null || endMins === null) {
    return { is_open: null, opening_status: raw };
  }

  const curMins = now.getHours() * 60 + now.getMinutes();
  const isOpen = startMins <= endMins ? curMins >= startMins && curMins <= endMins : curMins >= startMins || curMins <= endMins;
  return {
    is_open: isOpen,
    opening_status: isOpen ? 'Open Now' : 'Closed'
  };
}

module.exports = {
  MANGALORE_LOCALITIES,
  DISCOVERY_CATEGORIES,
  MANGALORE_BUSINESSES,
  findLocalityByName,
  computeOpeningStatus
};
