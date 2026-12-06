// Demo data only. Names come from a fixed list and every phone number starts
// with 90000, so nothing here can be mistaken for a real person (R8.4).
// There are deliberately no ratings or reviews: those must come from real bookings (R8.1).

export const DEMO_PASSWORD = 'demo1234';

// Change these to your own city before a demo. Offsets below are in degrees (~1.1 km per 0.01).
export const DEMO_CITY = { name: 'Pune', lat: 18.5204, lng: 73.8567 };

export const DEMO_PROVIDERS = [
  { name: 'Ramesh K.', category: 'electrician', area: 'Kothrud', dLat: -0.012, dLng: -0.045, radiusKm: 8, experienceYears: 6, verified: true, bio: 'Wiring, fans, switchboards and inverter fitting.' },
  { name: 'Sunil P.', category: 'electrician', area: 'Shivajinagar', dLat: 0.010, dLng: -0.008, radiusKm: 6, experienceYears: 3, verified: true, bio: 'Quick home electrical repairs.' },
  { name: 'Imran S.', category: 'electrician', area: 'Hadapsar', dLat: -0.022, dLng: 0.075, radiusKm: 10, experienceYears: 11, verified: true, bio: 'Full house wiring and MCB work.' },
  { name: 'Vikas M.', category: 'plumber', area: 'Baner', dLat: 0.040, dLng: -0.060, radiusKm: 7, experienceYears: 8, verified: true, bio: 'Leaks, taps, bathroom fittings.' },
  { name: 'Joseph D.', category: 'plumber', area: 'Camp', dLat: -0.005, dLng: 0.020, radiusKm: 5, experienceYears: 2, verified: true, bio: 'Small plumbing jobs, same day.' },
  { name: 'Ganesh T.', category: 'carpenter', area: 'Aundh', dLat: 0.035, dLng: -0.040, radiusKm: 9, experienceYears: 14, verified: true, bio: 'Furniture repair and modular fitting.' },
  { name: 'Prakash N.', category: 'ac_repair', area: 'Viman Nagar', dLat: 0.045, dLng: 0.060, radiusKm: 12, experienceYears: 7, verified: true, bio: 'Split and window AC service, gas refill.' },
  { name: 'Anil R.', category: 'appliance_repair', area: 'Wakad', dLat: 0.075, dLng: -0.095, radiusKm: 10, experienceYears: 5, verified: true, bio: 'Washing machine, fridge and microwave repair.' },
  { name: 'Meena J.', category: 'home_cleaning', area: 'Kharadi', dLat: 0.030, dLng: 0.090, radiusKm: 10, experienceYears: 4, verified: true, bio: 'Kitchen and bathroom deep cleaning.' },
  { name: 'Sanjay B.', category: 'painter', area: 'Katraj', dLat: -0.065, dLng: 0.005, radiusKm: 15, experienceYears: 9, verified: true, bio: 'Interior painting and touch-ups.' },
  { name: 'Kavita L.', category: 'salon_at_home', area: 'Deccan', dLat: 0.002, dLng: -0.015, radiusKm: 6, experienceYears: 5, verified: true, bio: 'Haircut, facial and grooming at home.' },
  { name: 'Deepak V.', category: 'electrician', area: 'Pimple Saudagar', dLat: 0.070, dLng: -0.060, radiusKm: 8, experienceYears: 1, verified: false, bio: 'New on KaamSetu, waiting for document check.' },
  // Added in Phase 9 so every category has a choice (about 50 providers). `price` scales
  // the category's standard prices so the ranking has real differences to compare;
  // `hours` picks a weekly pattern from DEMO_HOURS; `also` adds a second category.
  { name: 'Mahesh G.', category: 'electrician', area: 'Kothrud', dLat: -0.016, dLng: -0.052, radiusKm: 7, experienceYears: 9, verified: true, price: 1.1, also: ['appliance_repair'], bio: 'Electrical work plus mixer and iron repair.' },
  { name: 'Farhan A.', category: 'electrician', area: 'Kondhwa', dLat: -0.061, dLng: 0.032, radiusKm: 9, experienceYears: 4, verified: true, price: 0.9, hours: 'late', bio: 'Evening visits for office-goers.' },
  { name: 'Rohit W.', category: 'electrician', area: 'Pimpri', dLat: 0.109, dLng: -0.053, radiusKm: 12, experienceYears: 12, verified: true, price: 1.2, hours: 'sunday', bio: 'Inverter, MCB and full rewiring.' },
  { name: 'Ajay C.', category: 'electrician', area: 'Swargate', dLat: -0.019, dLng: 0.007, radiusKm: 5, experienceYears: 2, verified: true, price: 0.9, bio: 'Fan, light and switch repairs nearby.' },
  { name: 'Nitin H.', category: 'plumber', area: 'Kalyani Nagar', dLat: 0.026, dLng: 0.047, radiusKm: 8, experienceYears: 10, verified: true, price: 1.15, bio: 'Bathroom fittings, geysers and pipelines.' },
  { name: 'Rafiq M.', category: 'plumber', area: 'Sinhagad Road', dLat: -0.044, dLng: -0.035, radiusKm: 9, experienceYears: 6, verified: true, hours: 'early', bio: 'Early morning leak repairs.' },
  { name: 'Suresh Y.', category: 'plumber', area: 'Model Colony', dLat: 0.009, dLng: -0.019, radiusKm: 6, experienceYears: 15, verified: true, price: 1.25, bio: 'Old building plumbing and tank cleaning.' },
  { name: 'Ravi D.', category: 'plumber', area: 'Wanowrie', dLat: -0.027, dLng: 0.044, radiusKm: 7, experienceYears: 3, verified: true, price: 0.85, hours: 'sunday', bio: 'Taps, flush tanks and blockages.' },
  { name: 'Manoj F.', category: 'plumber', area: 'Balewadi', dLat: 0.056, dLng: -0.078, radiusKm: 10, experienceYears: 5, verified: false, bio: 'New on KaamSetu, waiting for document check.' },
  { name: 'Babu S.', category: 'carpenter', area: 'Erandwane', dLat: -0.010, dLng: -0.023, radiusKm: 8, experienceYears: 18, verified: true, price: 1.2, also: ['painter'], bio: 'Furniture polish, repair and small paint jobs.' },
  { name: 'Harish O.', category: 'carpenter', area: 'Hadapsar', dLat: -0.022, dLng: 0.080, radiusKm: 10, experienceYears: 7, verified: true, bio: 'Bed, wardrobe and kitchen cabinet repair.' },
  { name: 'Yusuf K.', category: 'carpenter', area: 'Yerawada', dLat: 0.032, dLng: 0.023, radiusKm: 8, experienceYears: 4, verified: true, price: 0.9, hours: 'late', bio: 'Door, lock and hinge work.' },
  { name: 'Tushar E.', category: 'carpenter', area: 'Chinchwad', dLat: 0.108, dLng: -0.073, radiusKm: 12, experienceYears: 11, verified: true, price: 1.1, bio: 'Modular furniture assembly.' },
  { name: 'Arjun I.', category: 'ac_repair', area: 'Magarpatta', dLat: -0.005, dLng: 0.070, radiusKm: 10, experienceYears: 6, verified: true, price: 0.95, also: ['appliance_repair'], bio: 'AC and fridge cooling problems.' },
  { name: 'Salim Q.', category: 'ac_repair', area: 'Camp', dLat: -0.004, dLng: 0.024, radiusKm: 8, experienceYears: 13, verified: true, price: 1.2, hours: 'sunday', bio: 'Split and cassette AC, gas charging.' },
  { name: 'Kiran U.', category: 'ac_repair', area: 'Bavdhan', dLat: -0.005, dLng: -0.075, radiusKm: 9, experienceYears: 3, verified: true, price: 0.85, bio: 'AC servicing and installation.' },
  { name: 'Pravin Z.', category: 'ac_repair', area: 'Dhanori', dLat: 0.071, dLng: 0.054, radiusKm: 11, experienceYears: 8, verified: true, bio: 'Window AC repair and service.' },
  { name: 'Dinesh X.', category: 'appliance_repair', area: 'Bibwewadi', dLat: -0.050, dLng: 0.008, radiusKm: 9, experienceYears: 10, verified: true, price: 1.1, bio: 'Washing machine and geyser repair.' },
  { name: 'Sameer N.', category: 'appliance_repair', area: 'Senapati Bapat Road', dLat: 0.010, dLng: -0.027, radiusKm: 6, experienceYears: 5, verified: true, hours: 'late', bio: 'Microwave, chimney and induction repair.' },
  { name: 'Gopal R.', category: 'appliance_repair', area: 'Vishrantwadi', dLat: 0.053, dLng: 0.021, radiusKm: 8, experienceYears: 2, verified: true, price: 0.85, bio: 'Fridge and TV repair.' },
  { name: 'Ashok T.', category: 'appliance_repair', area: 'Undri', dLat: -0.064, dLng: 0.058, radiusKm: 10, experienceYears: 16, verified: false, bio: 'New on KaamSetu, waiting for document check.' },
  { name: 'Sunita P.', category: 'home_cleaning', area: 'Koregaon Park', dLat: 0.016, dLng: 0.037, radiusKm: 8, experienceYears: 7, verified: true, price: 1.15, bio: 'Full home and sofa cleaning.' },
  { name: 'Rekha M.', category: 'home_cleaning', area: 'Warje', dLat: -0.036, dLng: -0.055, radiusKm: 9, experienceYears: 3, verified: true, price: 0.9, hours: 'early', bio: 'Kitchen and bathroom cleaning.' },
  { name: 'Lata S.', category: 'home_cleaning', area: 'Aundh', dLat: 0.038, dLng: -0.044, radiusKm: 7, experienceYears: 9, verified: true, hours: 'sunday', bio: 'Move-in and move-out deep cleaning.' },
  { name: 'Asha V.', category: 'home_cleaning', area: 'Market Yard', dLat: -0.033, dLng: 0.010, radiusKm: 8, experienceYears: 5, verified: true, bio: 'Weekly home cleaning.' },
  { name: 'Vijay L.', category: 'painter', area: 'Karve Nagar', dLat: -0.031, dLng: -0.037, radiusKm: 12, experienceYears: 11, verified: true, price: 1.1, bio: 'Interior and exterior painting.' },
  { name: 'Shankar B.', category: 'painter', area: 'Lohegaon', dLat: 0.073, dLng: 0.068, radiusKm: 14, experienceYears: 20, verified: true, price: 1.25, bio: 'Texture painting and waterproofing.' },
  { name: 'Amit J.', category: 'painter', area: 'Kasba Peth', dLat: 0.000, dLng: 0.003, radiusKm: 6, experienceYears: 4, verified: true, price: 0.9, bio: 'Single room and touch-up painting.' },
  { name: 'Pooja R.', category: 'salon_at_home', area: 'Kalyani Nagar', dLat: 0.024, dLng: 0.050, radiusKm: 8, experienceYears: 6, verified: true, price: 1.2, hours: 'sunday', bio: 'Facials, waxing and hair care.' },
  { name: 'Neha T.', category: 'salon_at_home', area: 'Baner', dLat: 0.042, dLng: -0.064, radiusKm: 9, experienceYears: 3, verified: true, price: 0.9, hours: 'late', bio: 'Evening grooming appointments.' },
  { name: 'Ritu K.', category: 'salon_at_home', area: 'Sadashiv Peth', dLat: -0.010, dLng: -0.008, radiusKm: 5, experienceYears: 8, verified: true, bio: 'Bridal and party makeup at home.' },
  { name: 'Santosh D.', category: 'pest_control', area: 'Shivajinagar', dLat: 0.012, dLng: -0.010, radiusKm: 12, experienceYears: 9, verified: true, bio: 'Cockroach, ant and termite treatment.' },
  { name: 'Bharat N.', category: 'pest_control', area: 'Fatima Nagar', dLat: -0.020, dLng: 0.045, radiusKm: 10, experienceYears: 6, verified: true, price: 0.9, hours: 'sunday', bio: 'Bed bug and mosquito treatment.' },
  { name: 'Ismail H.', category: 'pest_control', area: 'Hinjewadi', dLat: 0.071, dLng: -0.118, radiusKm: 15, experienceYears: 12, verified: true, price: 1.15, bio: 'Society and home pest control.' },
  { name: 'Kunal G.', category: 'pest_control', area: 'Narhe', dLat: -0.070, dLng: -0.032, radiusKm: 10, experienceYears: 2, verified: true, price: 0.85, bio: 'Herbal pest treatment.' },
  { name: 'Mohan C.', category: 'ro_service', area: 'Deccan', dLat: 0.004, dLng: -0.018, radiusKm: 10, experienceYears: 8, verified: true, bio: 'RO service, filter and membrane change.' },
  { name: 'Altaf W.', category: 'ro_service', area: 'Mundhwa', dLat: 0.013, dLng: 0.074, radiusKm: 12, experienceYears: 5, verified: true, price: 0.9, also: ['appliance_repair'], bio: 'Water purifier and geyser repair.' },
  { name: 'Prashant E.', category: 'ro_service', area: 'Bhosari', dLat: 0.100, dLng: -0.007, radiusKm: 14, experienceYears: 3, verified: true, price: 0.95, hours: 'early', bio: 'RO installation and service.' },
];

const fixed = (title, rupees, minutes, warrantyDays = 7) =>
  ({ title, pricingModel: 'FIXED', pricePaise: rupees * 100, durationMinutes: minutes, warrantyDays });
const hourly = (title, rupeesPerHour, minutes) =>
  ({ title, pricingModel: 'HOURLY', pricePaise: rupeesPerHour * 100, durationMinutes: minutes, warrantyDays: 0 });
const inspection = (title, visitRupees, minutes, warrantyDays = 30) =>
  ({ title, pricingModel: 'INSPECTION', visitChargePaise: visitRupees * 100, durationMinutes: minutes, warrantyDays });

// Weekly working hours (day 0 = Sunday; a unit is 30 minutes, so 18 = 9:00 AM).
const week = (days, startUnit, endUnit) => days.map((day) => ({ day, startUnit, endUnit }));
export const DEMO_HOURS = {
  sunday: week([0, 1, 2, 3, 4, 5, 6], 18, 36), // every day, 9 AM to 6 PM
  early: week([1, 2, 3, 4, 5, 6], 14, 30), // 7 AM to 3 PM
  late: week([1, 2, 3, 4, 5, 6], 24, 42), // 12 noon to 9 PM
};

export const DEMO_SERVICES = {
  electrician: [fixed('Ceiling fan installation', 299, 60), inspection('Wiring fault check', 149, 60)],
  plumber: [fixed('Tap replacement', 199, 30), inspection('Leakage inspection', 149, 60)],
  carpenter: [fixed('Door lock fitting', 249, 60), inspection('Furniture repair', 199, 60)],
  ac_repair: [fixed('AC service (split)', 599, 90, 30), inspection('AC not cooling check', 299, 60)],
  appliance_repair: [inspection('Washing machine repair', 249, 60), inspection('Refrigerator repair', 249, 60)],
  home_cleaning: [hourly('Kitchen deep cleaning', 400, 180), hourly('Bathroom cleaning', 350, 120)],
  painter: [inspection('Wall painting estimate', 0, 60, 90), hourly('Touch-up painting', 300, 120)],
  salon_at_home: [fixed('Haircut at home', 299, 60, 0), fixed('Facial at home', 799, 90, 0)],
  pest_control: [fixed('Cockroach treatment (1 BHK)', 899, 90, 30), inspection('Termite check', 199, 60, 90)],
  ro_service: [fixed('RO filter change', 499, 45, 30), inspection('RO not working check', 199, 45, 30)],
};
