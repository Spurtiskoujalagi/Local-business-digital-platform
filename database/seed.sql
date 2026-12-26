-- LocalBiz Seed Data

USE localbiz_db;

INSERT INTO businesses (
  name, category, location, address, contact_number, email, website, opening_hours, description, services_offered, is_featured
) VALUES
(
  'Cedar & Bean Roastery',
  'Cafes & Dining',
  'Indiranagar, Bengaluru',
  '42 12th Main Road, HAL 2nd Stage, Indiranagar, Bengaluru 560038',
  '+91 80 4123 7890',
  'hello@cedarandbean.in',
  'https://cedarandbean.in',
  'Mon - Sun: 7:30 AM - 10:00 PM',
  'Neighborhood specialty coffee roastery and all-day bakery serving single-origin pour-overs, sourdough sandwiches, and quiet workspace seating.',
  'Specialty Coffee, Artisan Bakery, Catering Trays, Coffee Beans',
  1
),
(
  'BrightFix Home Services',
  'Home Services',
  'Koramangala, Bengaluru',
  '18 5th Block, 80 Feet Road, Koramangala, Bengaluru 560095',
  '+91 98450 22314',
  'support@brightfixhomes.in',
  'https://brightfixhomes.in',
  'Mon - Sat: 8:00 AM - 8:00 PM',
  'Licensed residential plumbing, electrical maintenance, and appliance repair with transparent upfront pricing and same-day neighborhood dispatch.',
  'Electrical Repairs, Plumbing Maintenance, AC Servicing, Carpentry',
  1
),
(
  'Greenleaf Dental Studio',
  'Health & Wellness',
  'Jayanagar, Bengaluru',
  '105 4th T Block, 11th Main Road, Jayanagar, Bengaluru 560041',
  '+91 80 2663 4512',
  'care@greenleafdental.in',
  'https://greenleafdental.in',
  'Mon - Sat: 9:30 AM - 7:30 PM',
  'Preventive and restorative family dentistry focused on gentle care, digital diagnostics, and clear treatment plans in a calm clinic setting.',
  'Routine Checkups, Teeth Whitening, Orthodontics, Pediatric Dentistry',
  1
),
(
  'CircuitCare Tech Repair',
  'Technology & Repair',
  'HSR Layout, Bengaluru',
  '27 Sector 2, 27th Main Road, HSR Layout, Bengaluru 560102',
  '+91 99001 44582',
  'desk@circuitcare.in',
  'https://circuitcare.in',
  'Mon - Sun: 10:00 AM - 8:30 PM',
  'Trusted local workshop for laptop diagnostics, screen and battery replacements, SSD upgrades, and data recovery for students and professionals.',
  'Laptop Repair, Phone Screen Replacement, Data Recovery, Hardware Upgrades',
  1
),
(
  'Loom & Linen Collective',
  'Retail & Boutiques',
  'Malleshwaram, Bengaluru',
  '64 Sampige Road, 8th Cross, Malleshwaram, Bengaluru 560003',
  '+91 80 2334 9087',
  'studio@loomandlinen.in',
  'https://loomandlinen.in',
  'Tue - Sun: 10:30 AM - 8:30 PM',
  'Independent textile boutique curating handwoven cotton apparel, home linens, and custom tailoring crafted with regional weavers.',
  'Handloom Apparel, Custom Tailoring, Home Furnishings, Gift Boxes',
  1
),
(
  'Northstar Learning Hub',
  'Education & Tutoring',
  'Whitefield, Bengaluru',
  '310 ITPL Main Road, Brookefield, Whitefield, Bengaluru 560037',
  '+91 97400 61820',
  'admissions@northstarhub.in',
  'https://northstarhub.in',
  'Mon - Sat: 9:00 AM - 7:00 PM',
  'Small-group STEM coaching, programming workshops, and career mentoring designed for high school and engineering students.',
  'Coding Bootcamps, Math & Physics Tutoring, Exam Prep, Project Mentoring',
  1
),
(
  'Summit Cycle & Auto Care',
  'Automotive',
  'JP Nagar, Bengaluru',
  '14 24th Main Road, Phase 2, JP Nagar, Bengaluru 560078',
  '+91 98802 33190',
  'service@summitautocare.in',
  'https://summitautocare.in',
  'Mon - Sat: 8:30 AM - 7:30 PM',
  'Multi-brand two-wheeler and car periodic servicing, wheel alignment, and EV battery health diagnostics with doorstep pickup.',
  'Periodic Servicing, Wheel Alignment, EV Diagnostics, Detailing',
  0
),
(
  'Stillwater Yoga & Rehab',
  'Fitness & Yoga',
  'Sadashivanagar, Bengaluru',
  '9 Sankey Tank Road, Sadashivanagar, Bengaluru 560080',
  '+91 96111 77420',
  'hello@stillwateryoga.in',
  'https://stillwateryoga.in',
  'Mon - Sun: 6:00 AM - 8:00 PM',
  'Sunlit movement studio offering small-batch Ashtanga yoga, posture therapy, and sports physiotherapy tailored to working professionals.',
  'Morning Yoga, Posture Therapy, Physiotherapy, Mindfulness Sessions',
  0
);
