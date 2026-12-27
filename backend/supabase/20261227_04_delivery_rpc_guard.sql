-- Server-side delivery-zone and total enforcement for the deployed shop RPCs.
-- Location ID relationships are seeded from assets/bd-locations.json
-- (HedaetShahriar/bangladesh-locations-dataset, MIT).
-- RPC callers must send named p_division_id, p_district_id, and p_thana_id.
-- Apply only after reviewing the deployed RPC contract. This file is not run
-- by the application or test suite.

BEGIN;

CREATE TABLE IF NOT EXISTS public.ba_delivery_location_ref (
  division_id integer NOT NULL,
  district_id integer NOT NULL,
  thana_id integer PRIMARY KEY,
  division_name text NOT NULL,
  district_name text NOT NULL,
  thana_name text NOT NULL,
  UNIQUE (division_id, district_id, thana_id)
);

INSERT INTO public.ba_delivery_location_ref
  (division_id, district_id, thana_id, division_name, district_name, thana_name)
VALUES
  (1, 9, 74, 'Chattagram', 'Comilla', 'Barura'),
  (1, 9, 75, 'Chattagram', 'Comilla', 'Brahmanpara'),
  (1, 9, 88, 'Chattagram', 'Comilla', 'Burichang'),
  (1, 9, 76, 'Chattagram', 'Comilla', 'Chandina'),
  (1, 9, 77, 'Chattagram', 'Comilla', 'Chauddagram'),
  (1, 9, 83, 'Chattagram', 'Comilla', 'Comilla Sadar'),
  (1, 9, 78, 'Chattagram', 'Comilla', 'Daudkandi'),
  (1, 9, 73, 'Chattagram', 'Comilla', 'Debidwar'),
  (1, 9, 79, 'Chattagram', 'Comilla', 'Homna'),
  (1, 9, 80, 'Chattagram', 'Comilla', 'Laksam'),
  (1, 9, 89, 'Chattagram', 'Comilla', 'Lalmai'),
  (1, 9, 84, 'Chattagram', 'Comilla', 'Meghna'),
  (1, 9, 85, 'Chattagram', 'Comilla', 'Monohargonj'),
  (1, 9, 81, 'Chattagram', 'Comilla', 'Muradnagar'),
  (1, 9, 82, 'Chattagram', 'Comilla', 'Nangalkot'),
  (1, 9, 86, 'Chattagram', 'Comilla', 'Sadarsouth'),
  (1, 9, 87, 'Chattagram', 'Comilla', 'Titas'),
  (1, 9, 567, 'Chattagram', 'Comilla', 'Bangra'),
  (1, 10, 90, 'Chattagram', 'Feni', 'Chhagalnaiya'),
  (1, 10, 95, 'Chattagram', 'Feni', 'Daganbhuiyan'),
  (1, 10, 91, 'Chattagram', 'Feni', 'Feni Sadar'),
  (1, 10, 93, 'Chattagram', 'Feni', 'Fulgazi'),
  (1, 10, 94, 'Chattagram', 'Feni', 'Parshuram'),
  (1, 10, 92, 'Chattagram', 'Feni', 'Sonagazi'),
  (1, 11, 101, 'Chattagram', 'Brahmanbaria', 'Akhaura'),
  (1, 11, 100, 'Chattagram', 'Brahmanbaria', 'Ashuganj'),
  (1, 11, 103, 'Chattagram', 'Brahmanbaria', 'Bancharampur'),
  (1, 11, 104, 'Chattagram', 'Brahmanbaria', 'Bijoynagar'),
  (1, 11, 96, 'Chattagram', 'Brahmanbaria', 'Brahmanbaria Sadar'),
  (1, 11, 97, 'Chattagram', 'Brahmanbaria', 'Kasba'),
  (1, 11, 102, 'Chattagram', 'Brahmanbaria', 'Nabinagar'),
  (1, 11, 98, 'Chattagram', 'Brahmanbaria', 'Nasirnagar'),
  (1, 11, 99, 'Chattagram', 'Brahmanbaria', 'Sarail'),
  (1, 12, 108, 'Chattagram', 'Rangamati', 'Baghaichari'),
  (1, 12, 109, 'Chattagram', 'Rangamati', 'Barkal'),
  (1, 12, 112, 'Chattagram', 'Rangamati', 'Belaichari'),
  (1, 12, 113, 'Chattagram', 'Rangamati', 'Juraichari'),
  (1, 12, 106, 'Chattagram', 'Rangamati', 'Kaptai'),
  (1, 12, 107, 'Chattagram', 'Rangamati', 'Kawkhali'),
  (1, 12, 110, 'Chattagram', 'Rangamati', 'Langadu'),
  (1, 12, 114, 'Chattagram', 'Rangamati', 'Naniarchar'),
  (1, 12, 111, 'Chattagram', 'Rangamati', 'Rajasthali'),
  (1, 12, 105, 'Chattagram', 'Rangamati', 'Rangamati Sadar'),
  (1, 13, 117, 'Chattagram', 'Noakhali', 'Begumganj'),
  (1, 13, 122, 'Chattagram', 'Noakhali', 'Chatkhil'),
  (1, 13, 116, 'Chattagram', 'Noakhali', 'Companiganj'),
  (1, 13, 118, 'Chattagram', 'Noakhali', 'Hatia'),
  (1, 13, 120, 'Chattagram', 'Noakhali', 'Kabirhat'),
  (1, 13, 115, 'Chattagram', 'Noakhali', 'Noakhali Sadar'),
  (1, 13, 121, 'Chattagram', 'Noakhali', 'Senbug'),
  (1, 13, 123, 'Chattagram', 'Noakhali', 'Sonaimori'),
  (1, 13, 119, 'Chattagram', 'Noakhali', 'Subarnachar'),
  (1, 14, 124, 'Chattagram', 'Chandpur', 'Haimchar'),
  (1, 14, 125, 'Chattagram', 'Chandpur', 'Kachua'),
  (1, 14, 126, 'Chattagram', 'Chandpur', 'Shahrasti'),
  (1, 14, 127, 'Chattagram', 'Chandpur', 'Chandpur Sadar'),
  (1, 14, 128, 'Chattagram', 'Chandpur', 'Matlab South'),
  (1, 14, 129, 'Chattagram', 'Chandpur', 'Hajiganj'),
  (1, 14, 130, 'Chattagram', 'Chandpur', 'Matlab North'),
  (1, 14, 131, 'Chattagram', 'Chandpur', 'Faridgonj'),
  (1, 15, 133, 'Chattagram', 'Lakshmipur', 'Kamalnagar'),
  (1, 15, 132, 'Chattagram', 'Lakshmipur', 'Lakshmipur Sadar'),
  (1, 15, 134, 'Chattagram', 'Lakshmipur', 'Raipur'),
  (1, 15, 136, 'Chattagram', 'Lakshmipur', 'Ramganj'),
  (1, 15, 135, 'Chattagram', 'Lakshmipur', 'Ramgati'),
  (1, 15, 568, 'Chattagram', 'Lakshmipur', 'Chandraganj'),
  (1, 16, 137, 'Chattagram', 'Chattogram', 'Rangunia'),
  (1, 16, 138, 'Chattagram', 'Chattogram', 'Sitakunda'),
  (1, 16, 139, 'Chattagram', 'Chattogram', 'Mirsharai'),
  (1, 16, 140, 'Chattagram', 'Chattogram', 'Patiya'),
  (1, 16, 141, 'Chattagram', 'Chattogram', 'Sandwip'),
  (1, 16, 142, 'Chattagram', 'Chattogram', 'Banshkhali'),
  (1, 16, 143, 'Chattagram', 'Chattogram', 'Boalkhali'),
  (1, 16, 144, 'Chattagram', 'Chattogram', 'Anwara'),
  (1, 16, 145, 'Chattagram', 'Chattogram', 'Chandanaish'),
  (1, 16, 146, 'Chattagram', 'Chattogram', 'Satkania'),
  (1, 16, 147, 'Chattagram', 'Chattogram', 'Lohagara'),
  (1, 16, 148, 'Chattagram', 'Chattogram', 'Hathazari'),
  (1, 16, 149, 'Chattagram', 'Chattogram', 'Fatikchhari'),
  (1, 16, 150, 'Chattagram', 'Chattogram', 'Raozan'),
  (1, 16, 151, 'Chattagram', 'Chattogram', 'Karnafuli'),
  (1, 16, 616, 'Chattagram', 'Chattogram', 'Kotwali'),
  (1, 16, 617, 'Chattagram', 'Chattogram', 'Double Mooring'),
  (1, 16, 618, 'Chattagram', 'Chattogram', 'Pahartali'),
  (1, 16, 619, 'Chattagram', 'Chattogram', 'Panchlaish'),
  (1, 16, 620, 'Chattagram', 'Chattogram', 'Khulshi'),
  (1, 16, 621, 'Chattagram', 'Chattogram', 'Halishahar'),
  (1, 16, 622, 'Chattagram', 'Chattogram', 'Chandgaon'),
  (1, 16, 623, 'Chattagram', 'Chattogram', 'Bakalia'),
  (1, 16, 624, 'Chattagram', 'Chattogram', 'Bayezid Bostami'),
  (1, 16, 625, 'Chattagram', 'Chattogram', 'Patenga'),
  (1, 16, 626, 'Chattagram', 'Chattogram', 'Chittagong Port'),
  (1, 16, 627, 'Chattagram', 'Chattogram', 'Jorargonj'),
  (1, 16, 628, 'Chattagram', 'Chattogram', 'Akbar Shah'),
  (1, 16, 629, 'Chattagram', 'Chattogram', 'EPZ'),
  (1, 17, 153, 'Chattagram', 'Coxsbazar', 'Chakaria'),
  (1, 17, 152, 'Chattagram', 'Coxsbazar', 'Coxsbazar Sadar'),
  (1, 17, 564, 'Chattagram', 'Coxsbazar', 'Eidgaon'),
  (1, 17, 154, 'Chattagram', 'Coxsbazar', 'Kutubdia'),
  (1, 17, 156, 'Chattagram', 'Coxsbazar', 'Moheshkhali'),
  (1, 17, 157, 'Chattagram', 'Coxsbazar', 'Pekua'),
  (1, 17, 158, 'Chattagram', 'Coxsbazar', 'Ramu'),
  (1, 17, 159, 'Chattagram', 'Coxsbazar', 'Teknaf'),
  (1, 17, 155, 'Chattagram', 'Coxsbazar', 'Ukhiya'),
  (1, 17, 569, 'Chattagram', 'Coxsbazar', 'Matamuhuri'),
  (1, 18, 161, 'Chattagram', 'Khagrachhari', 'Dighinala'),
  (1, 18, 168, 'Chattagram', 'Khagrachhari', 'Guimara'),
  (1, 18, 160, 'Chattagram', 'Khagrachhari', 'Khagrachhari Sadar'),
  (1, 18, 163, 'Chattagram', 'Khagrachhari', 'Laxmichhari'),
  (1, 18, 165, 'Chattagram', 'Khagrachhari', 'Manikchari'),
  (1, 18, 167, 'Chattagram', 'Khagrachhari', 'Matiranga'),
  (1, 18, 164, 'Chattagram', 'Khagrachhari', 'Mohalchari'),
  (1, 18, 162, 'Chattagram', 'Khagrachhari', 'Panchari'),
  (1, 18, 166, 'Chattagram', 'Khagrachhari', 'Ramgarh'),
  (1, 19, 169, 'Chattagram', 'Bandarban', 'Bandarban Sadar'),
  (1, 19, 170, 'Chattagram', 'Bandarban', 'Alikadam'),
  (1, 19, 171, 'Chattagram', 'Bandarban', 'Naikhongchhari'),
  (1, 19, 172, 'Chattagram', 'Bandarban', 'Rowangchhari'),
  (1, 19, 173, 'Chattagram', 'Bandarban', 'Lama'),
  (1, 19, 174, 'Chattagram', 'Bandarban', 'Ruma'),
  (1, 19, 175, 'Chattagram', 'Bandarban', 'Thanchi'),
  (2, 20, 176, 'Rajshahi', 'Sirajganj', 'Belkuchi'),
  (2, 20, 177, 'Rajshahi', 'Sirajganj', 'Chauhali'),
  (2, 20, 178, 'Rajshahi', 'Sirajganj', 'Kamarkhand'),
  (2, 20, 179, 'Rajshahi', 'Sirajganj', 'Kazipur'),
  (2, 20, 180, 'Rajshahi', 'Sirajganj', 'Raigonj'),
  (2, 20, 181, 'Rajshahi', 'Sirajganj', 'Shahjadpur'),
  (2, 20, 182, 'Rajshahi', 'Sirajganj', 'Sirajganj Sadar'),
  (2, 20, 183, 'Rajshahi', 'Sirajganj', 'Tarash'),
  (2, 20, 184, 'Rajshahi', 'Sirajganj', 'Ullapara'),
  (2, 21, 190, 'Rajshahi', 'Pabna', 'Atghoria'),
  (2, 21, 189, 'Rajshahi', 'Pabna', 'Bera'),
  (2, 21, 187, 'Rajshahi', 'Pabna', 'Bhangura'),
  (2, 21, 191, 'Rajshahi', 'Pabna', 'Chatmohar'),
  (2, 21, 193, 'Rajshahi', 'Pabna', 'Faridpur'),
  (2, 21, 186, 'Rajshahi', 'Pabna', 'Ishurdi'),
  (2, 21, 188, 'Rajshahi', 'Pabna', 'Pabna Sadar'),
  (2, 21, 192, 'Rajshahi', 'Pabna', 'Santhia'),
  (2, 21, 185, 'Rajshahi', 'Pabna', 'Sujanagar'),
  (2, 22, 199, 'Rajshahi', 'Bogura', 'Adamdighi'),
  (2, 22, 195, 'Rajshahi', 'Bogura', 'Bogra Sadar'),
  (2, 22, 202, 'Rajshahi', 'Bogura', 'Dhunot'),
  (2, 22, 198, 'Rajshahi', 'Bogura', 'Dupchanchia'),
  (2, 22, 203, 'Rajshahi', 'Bogura', 'Gabtali'),
  (2, 22, 194, 'Rajshahi', 'Bogura', 'Kahaloo'),
  (2, 22, 200, 'Rajshahi', 'Bogura', 'Nondigram'),
  (2, 22, 197, 'Rajshahi', 'Bogura', 'Shajahanpur'),
  (2, 22, 196, 'Rajshahi', 'Bogura', 'Shariakandi'),
  (2, 22, 204, 'Rajshahi', 'Bogura', 'Sherpur'),
  (2, 22, 205, 'Rajshahi', 'Bogura', 'Shibganj'),
  (2, 22, 201, 'Rajshahi', 'Bogura', 'Sonatala'),
  (2, 22, 570, 'Rajshahi', 'Bogura', 'Mokamtola'),
  (2, 23, 206, 'Rajshahi', 'Rajshahi', 'Paba'),
  (2, 23, 207, 'Rajshahi', 'Rajshahi', 'Durgapur'),
  (2, 23, 208, 'Rajshahi', 'Rajshahi', 'Mohonpur'),
  (2, 23, 209, 'Rajshahi', 'Rajshahi', 'Charghat'),
  (2, 23, 210, 'Rajshahi', 'Rajshahi', 'Puthia'),
  (2, 23, 211, 'Rajshahi', 'Rajshahi', 'Bagha'),
  (2, 23, 212, 'Rajshahi', 'Rajshahi', 'Godagari'),
  (2, 23, 213, 'Rajshahi', 'Rajshahi', 'Tanore'),
  (2, 23, 214, 'Rajshahi', 'Rajshahi', 'Bagmara'),
  (2, 23, 631, 'Rajshahi', 'Rajshahi', 'Boalia'),
  (2, 23, 632, 'Rajshahi', 'Rajshahi', 'Matihar'),
  (2, 23, 633, 'Rajshahi', 'Rajshahi', 'Rajpara'),
  (2, 23, 634, 'Rajshahi', 'Rajshahi', 'Shah Makhdum'),
  (2, 24, 218, 'Rajshahi', 'Natore', 'Bagatipara'),
  (2, 24, 217, 'Rajshahi', 'Natore', 'Baraigram'),
  (2, 24, 220, 'Rajshahi', 'Natore', 'Gurudaspur'),
  (2, 24, 219, 'Rajshahi', 'Natore', 'Lalpur'),
  (2, 24, 221, 'Rajshahi', 'Natore', 'Naldanga'),
  (2, 24, 215, 'Rajshahi', 'Natore', 'Natore Sadar'),
  (2, 24, 216, 'Rajshahi', 'Natore', 'Singra'),
  (2, 25, 222, 'Rajshahi', 'Joypurhat', 'Akkelpur'),
  (2, 25, 226, 'Rajshahi', 'Joypurhat', 'Joypurhat Sadar'),
  (2, 25, 223, 'Rajshahi', 'Joypurhat', 'Kalai'),
  (2, 25, 224, 'Rajshahi', 'Joypurhat', 'Khetlal'),
  (2, 25, 225, 'Rajshahi', 'Joypurhat', 'Panchbibi'),
  (2, 26, 230, 'Rajshahi', 'Chapainawabganj', 'Bholahat'),
  (2, 26, 227, 'Rajshahi', 'Chapainawabganj', 'Chapainawabganj Sadar'),
  (2, 26, 228, 'Rajshahi', 'Chapainawabganj', 'Gomostapur'),
  (2, 26, 229, 'Rajshahi', 'Chapainawabganj', 'Nachol'),
  (2, 26, 231, 'Rajshahi', 'Chapainawabganj', 'Shibganj'),
  (2, 27, 232, 'Rajshahi', 'Naogaon', 'Mohadevpur'),
  (2, 27, 233, 'Rajshahi', 'Naogaon', 'Badalgachi'),
  (2, 27, 234, 'Rajshahi', 'Naogaon', 'Patnitala'),
  (2, 27, 235, 'Rajshahi', 'Naogaon', 'Dhamoirhat'),
  (2, 27, 236, 'Rajshahi', 'Naogaon', 'Niamatpur'),
  (2, 27, 237, 'Rajshahi', 'Naogaon', 'Manda'),
  (2, 27, 238, 'Rajshahi', 'Naogaon', 'Atrai'),
  (2, 27, 239, 'Rajshahi', 'Naogaon', 'Raninagar'),
  (2, 27, 240, 'Rajshahi', 'Naogaon', 'Naogaon Sadar'),
  (2, 27, 241, 'Rajshahi', 'Naogaon', 'Porsha'),
  (2, 27, 242, 'Rajshahi', 'Naogaon', 'Sapahar'),
  (3, 28, 244, 'Khulna', 'Jashore', 'Abhaynagar'),
  (3, 28, 245, 'Khulna', 'Jashore', 'Bagherpara'),
  (3, 28, 246, 'Khulna', 'Jashore', 'Chougachha'),
  (3, 28, 249, 'Khulna', 'Jashore', 'Jessore Sadar'),
  (3, 28, 247, 'Khulna', 'Jashore', 'Jhikargacha'),
  (3, 28, 248, 'Khulna', 'Jashore', 'Keshabpur'),
  (3, 28, 243, 'Khulna', 'Jashore', 'Manirampur'),
  (3, 28, 250, 'Khulna', 'Jashore', 'Sharsha'),
  (3, 29, 251, 'Khulna', 'Satkhira', 'Assasuni'),
  (3, 29, 252, 'Khulna', 'Satkhira', 'Debhata'),
  (3, 29, 253, 'Khulna', 'Satkhira', 'Kalaroa'),
  (3, 29, 257, 'Khulna', 'Satkhira', 'Kaliganj'),
  (3, 29, 254, 'Khulna', 'Satkhira', 'Satkhira Sadar'),
  (3, 29, 255, 'Khulna', 'Satkhira', 'Shyamnagar'),
  (3, 29, 256, 'Khulna', 'Satkhira', 'Tala'),
  (3, 30, 260, 'Khulna', 'Meherpur', 'Gangni'),
  (3, 30, 259, 'Khulna', 'Meherpur', 'Meherpur Sadar'),
  (3, 30, 258, 'Khulna', 'Meherpur', 'Mujibnagar'),
  (3, 31, 263, 'Khulna', 'Narail', 'Kalia'),
  (3, 31, 262, 'Khulna', 'Narail', 'Lohagara'),
  (3, 31, 261, 'Khulna', 'Narail', 'Narail Sadar'),
  (3, 32, 265, 'Khulna', 'Chuadanga', 'Alamdanga'),
  (3, 32, 264, 'Khulna', 'Chuadanga', 'Chuadanga Sadar'),
  (3, 32, 266, 'Khulna', 'Chuadanga', 'Damurhuda'),
  (3, 32, 267, 'Khulna', 'Chuadanga', 'Jibannagar'),
  (3, 33, 273, 'Khulna', 'Kushtia', 'Bheramara'),
  (3, 33, 272, 'Khulna', 'Kushtia', 'Daulatpur'),
  (3, 33, 270, 'Khulna', 'Kushtia', 'Khoksa'),
  (3, 33, 269, 'Khulna', 'Kushtia', 'Kumarkhali'),
  (3, 33, 268, 'Khulna', 'Kushtia', 'Kushtia Sadar'),
  (3, 33, 271, 'Khulna', 'Kushtia', 'Mirpur'),
  (3, 34, 276, 'Khulna', 'Magura', 'Magura Sadar'),
  (3, 34, 277, 'Khulna', 'Magura', 'Mohammadpur'),
  (3, 34, 274, 'Khulna', 'Magura', 'Shalikha'),
  (3, 34, 275, 'Khulna', 'Magura', 'Sreepur'),
  (3, 35, 278, 'Khulna', 'Khulna', 'Paikgasa'),
  (3, 35, 279, 'Khulna', 'Khulna', 'Fultola'),
  (3, 35, 280, 'Khulna', 'Khulna', 'Digholia'),
  (3, 35, 281, 'Khulna', 'Khulna', 'Rupsha'),
  (3, 35, 282, 'Khulna', 'Khulna', 'Terokhada'),
  (3, 35, 283, 'Khulna', 'Khulna', 'Dumuria'),
  (3, 35, 284, 'Khulna', 'Khulna', 'Botiaghata'),
  (3, 35, 285, 'Khulna', 'Khulna', 'Dakop'),
  (3, 35, 286, 'Khulna', 'Khulna', 'Koyra'),
  (3, 35, 627, 'Khulna', 'Khulna', 'Khulna Sadar'),
  (3, 35, 628, 'Khulna', 'Khulna', 'Khalishpur'),
  (3, 35, 629, 'Khulna', 'Khulna', 'Sonadanga'),
  (3, 35, 630, 'Khulna', 'Khulna', 'Khan Jahan Ali'),
  (3, 35, 634, 'Khulna', 'Khulna', 'Daulatpur'),
  (3, 36, 288, 'Khulna', 'Bagerhat', 'Bagerhat Sadar'),
  (3, 36, 295, 'Khulna', 'Bagerhat', 'Chitalmari'),
  (3, 36, 287, 'Khulna', 'Bagerhat', 'Fakirhat'),
  (3, 36, 293, 'Khulna', 'Bagerhat', 'Kachua'),
  (3, 36, 289, 'Khulna', 'Bagerhat', 'Mollahat'),
  (3, 36, 294, 'Khulna', 'Bagerhat', 'Mongla'),
  (3, 36, 292, 'Khulna', 'Bagerhat', 'Morrelganj'),
  (3, 36, 291, 'Khulna', 'Bagerhat', 'Rampal'),
  (3, 36, 290, 'Khulna', 'Bagerhat', 'Sarankhola'),
  (3, 37, 298, 'Khulna', 'Jhenaidah', 'Harinakundu'),
  (3, 37, 296, 'Khulna', 'Jhenaidah', 'Jhenaidah Sadar'),
  (3, 37, 299, 'Khulna', 'Jhenaidah', 'Kaliganj'),
  (3, 37, 300, 'Khulna', 'Jhenaidah', 'Kotchandpur'),
  (3, 37, 301, 'Khulna', 'Jhenaidah', 'Moheshpur'),
  (3, 37, 297, 'Khulna', 'Jhenaidah', 'Shailkupa'),
  (4, 38, 302, 'Barisal', 'Jhalakathi', 'Jhalakathi Sadar'),
  (4, 38, 303, 'Barisal', 'Jhalakathi', 'Kathalia'),
  (4, 38, 304, 'Barisal', 'Jhalakathi', 'Nalchity'),
  (4, 38, 305, 'Barisal', 'Jhalakathi', 'Rajapur'),
  (4, 39, 306, 'Barisal', 'Patuakhali', 'Bauphal'),
  (4, 39, 307, 'Barisal', 'Patuakhali', 'Patuakhali Sadar'),
  (4, 39, 308, 'Barisal', 'Patuakhali', 'Dumki'),
  (4, 39, 309, 'Barisal', 'Patuakhali', 'Dashmina'),
  (4, 39, 310, 'Barisal', 'Patuakhali', 'Kalapara'),
  (4, 39, 311, 'Barisal', 'Patuakhali', 'Mirzaganj'),
  (4, 39, 312, 'Barisal', 'Patuakhali', 'Galachipa'),
  (4, 39, 313, 'Barisal', 'Patuakhali', 'Rangabali'),
  (4, 40, 314, 'Barisal', 'Pirojpur', 'Pirojpur Sadar'),
  (4, 40, 315, 'Barisal', 'Pirojpur', 'Nazirpur'),
  (4, 40, 316, 'Barisal', 'Pirojpur', 'Kawkhali'),
  (4, 40, 317, 'Barisal', 'Pirojpur', 'Zianagar'),
  (4, 40, 318, 'Barisal', 'Pirojpur', 'Bhandaria'),
  (4, 40, 319, 'Barisal', 'Pirojpur', 'Mathbaria'),
  (4, 40, 320, 'Barisal', 'Pirojpur', 'Nesarabad'),
  (4, 40, 574, 'Barisal', 'Pirojpur', 'Indurkani'),
  (4, 41, 321, 'Barisal', 'Barisal', 'Barisal Sadar'),
  (4, 41, 322, 'Barisal', 'Barisal', 'Bakerganj'),
  (4, 41, 323, 'Barisal', 'Barisal', 'Babuganj'),
  (4, 41, 324, 'Barisal', 'Barisal', 'Wazirpur'),
  (4, 41, 325, 'Barisal', 'Barisal', 'Banaripara'),
  (4, 41, 326, 'Barisal', 'Barisal', 'Gournadi'),
  (4, 41, 327, 'Barisal', 'Barisal', 'Agailjhara'),
  (4, 41, 328, 'Barisal', 'Barisal', 'Mehendiganj'),
  (4, 41, 329, 'Barisal', 'Barisal', 'Muladi'),
  (4, 41, 330, 'Barisal', 'Barisal', 'Hizla'),
  (4, 41, 636, 'Barisal', 'Barisal', 'Kotwali'),
  (4, 42, 331, 'Barisal', 'Bhola', 'Bhola Sadar'),
  (4, 42, 332, 'Barisal', 'Bhola', 'Borhan Sddin'),
  (4, 42, 333, 'Barisal', 'Bhola', 'Charfesson'),
  (4, 42, 334, 'Barisal', 'Bhola', 'Doulatkhan'),
  (4, 42, 335, 'Barisal', 'Bhola', 'Monpura'),
  (4, 42, 336, 'Barisal', 'Bhola', 'Tazumuddin'),
  (4, 42, 337, 'Barisal', 'Bhola', 'Lalmohan'),
  (4, 43, 338, 'Barisal', 'Barguna', 'Amtali'),
  (4, 43, 339, 'Barisal', 'Barguna', 'Barguna Sadar'),
  (4, 43, 340, 'Barisal', 'Barguna', 'Betagi'),
  (4, 43, 341, 'Barisal', 'Barguna', 'Bamna'),
  (4, 43, 342, 'Barisal', 'Barguna', 'Pathorghata'),
  (4, 43, 343, 'Barisal', 'Barguna', 'Taltali'),
  (5, 46, 366, 'Sylhet', 'Habiganj', 'Ajmiriganj'),
  (5, 46, 365, 'Sylhet', 'Habiganj', 'Bahubal'),
  (5, 46, 367, 'Sylhet', 'Habiganj', 'Baniachong'),
  (5, 46, 369, 'Sylhet', 'Habiganj', 'Chunarughat'),
  (5, 46, 370, 'Sylhet', 'Habiganj', 'Habiganj Sadar'),
  (5, 46, 368, 'Sylhet', 'Habiganj', 'Lakhai'),
  (5, 46, 371, 'Sylhet', 'Habiganj', 'Madhabpur'),
  (5, 46, 364, 'Sylhet', 'Habiganj', 'Nabiganj'),
  (5, 45, 357, 'Sylhet', 'Moulvibazar', 'Barlekha'),
  (5, 45, 363, 'Sylhet', 'Moulvibazar', 'Juri'),
  (5, 45, 358, 'Sylhet', 'Moulvibazar', 'Kamolganj'),
  (5, 45, 359, 'Sylhet', 'Moulvibazar', 'Kulaura'),
  (5, 45, 360, 'Sylhet', 'Moulvibazar', 'Moulvibazar Sadar'),
  (5, 45, 361, 'Sylhet', 'Moulvibazar', 'Rajnagar'),
  (5, 45, 362, 'Sylhet', 'Moulvibazar', 'Sreemangal'),
  (5, 47, 374, 'Sylhet', 'Sunamganj', 'Bishwambarpur'),
  (5, 47, 375, 'Sylhet', 'Sunamganj', 'Chhatak'),
  (5, 47, 382, 'Sylhet', 'Sunamganj', 'Derai'),
  (5, 47, 379, 'Sylhet', 'Sunamganj', 'Dharmapasha'),
  (5, 47, 377, 'Sylhet', 'Sunamganj', 'Dowarabazar'),
  (5, 47, 376, 'Sylhet', 'Sunamganj', 'Jagannathpur'),
  (5, 47, 380, 'Sylhet', 'Sunamganj', 'Jamalganj'),
  (5, 47, 565, 'Sylhet', 'Sunamganj', 'Madhyanagar'),
  (5, 47, 381, 'Sylhet', 'Sunamganj', 'Shalla'),
  (5, 47, 373, 'Sylhet', 'Sunamganj', 'South Sunamganj'),
  (5, 47, 372, 'Sylhet', 'Sunamganj', 'Sunamganj Sadar'),
  (5, 47, 378, 'Sylhet', 'Sunamganj', 'Tahirpur'),
  (5, 44, 344, 'Sylhet', 'Sylhet', 'Balaganj'),
  (5, 44, 345, 'Sylhet', 'Sylhet', 'Beanibazar'),
  (5, 44, 346, 'Sylhet', 'Sylhet', 'Bishwanath'),
  (5, 44, 347, 'Sylhet', 'Sylhet', 'Companiganj'),
  (5, 44, 348, 'Sylhet', 'Sylhet', 'Fenchuganj'),
  (5, 44, 349, 'Sylhet', 'Sylhet', 'Golapganj'),
  (5, 44, 350, 'Sylhet', 'Sylhet', 'Gowainghat'),
  (5, 44, 351, 'Sylhet', 'Sylhet', 'Jaintiapur'),
  (5, 44, 352, 'Sylhet', 'Sylhet', 'Kanaighat'),
  (5, 44, 353, 'Sylhet', 'Sylhet', 'Sylhet Sadar'),
  (5, 44, 354, 'Sylhet', 'Sylhet', 'Zakiganj'),
  (5, 44, 355, 'Sylhet', 'Sylhet', 'Dakshinsurma'),
  (5, 44, 356, 'Sylhet', 'Sylhet', 'Osmaninagar'),
  (5, 44, 635, 'Sylhet', 'Sylhet', 'Zindabazar'),
  (5, 44, 640, 'Sylhet', 'Sylhet', 'Jalalabad'),
  (6, 48, 383, 'Dhaka', 'Narsingdi', 'Belabo'),
  (6, 48, 384, 'Dhaka', 'Narsingdi', 'Monohardi'),
  (6, 48, 385, 'Dhaka', 'Narsingdi', 'Narsingdi Sadar'),
  (6, 48, 386, 'Dhaka', 'Narsingdi', 'Palash'),
  (6, 48, 387, 'Dhaka', 'Narsingdi', 'Raipura'),
  (6, 48, 388, 'Dhaka', 'Narsingdi', 'Shibpur'),
  (6, 49, 389, 'Dhaka', 'Gazipur', 'Kaliganj'),
  (6, 49, 390, 'Dhaka', 'Gazipur', 'Kaliakair'),
  (6, 49, 391, 'Dhaka', 'Gazipur', 'Kapasia'),
  (6, 49, 392, 'Dhaka', 'Gazipur', 'Gazipur Sadar'),
  (6, 49, 393, 'Dhaka', 'Gazipur', 'Sreepur'),
  (6, 49, 641, 'Dhaka', 'Gazipur', 'Tongi'),
  (6, 50, 398, 'Dhaka', 'Shariatpur', 'Bhedarganj'),
  (6, 50, 399, 'Dhaka', 'Shariatpur', 'Damudya'),
  (6, 50, 397, 'Dhaka', 'Shariatpur', 'Gosairhat'),
  (6, 50, 395, 'Dhaka', 'Shariatpur', 'Naria'),
  (6, 50, 394, 'Dhaka', 'Shariatpur', 'Shariatpur Sadar'),
  (6, 50, 396, 'Dhaka', 'Shariatpur', 'Zajira'),
  (6, 51, 400, 'Dhaka', 'Narayanganj', 'Araihazar'),
  (6, 51, 401, 'Dhaka', 'Narayanganj', 'Bandar'),
  (6, 51, 402, 'Dhaka', 'Narayanganj', 'Narayanganj Sadar'),
  (6, 51, 403, 'Dhaka', 'Narayanganj', 'Rupganj'),
  (6, 51, 404, 'Dhaka', 'Narayanganj', 'Sonargaon'),
  (6, 51, 638, 'Dhaka', 'Narayanganj', 'Fatullah'),
  (6, 51, 639, 'Dhaka', 'Narayanganj', 'Siddhirganj'),
  (6, 51, 640, 'Dhaka', 'Narayanganj', 'Baidder Bazar'),
  (6, 52, 405, 'Dhaka', 'Tangail', 'Basail'),
  (6, 52, 406, 'Dhaka', 'Tangail', 'Bhuapur'),
  (6, 52, 407, 'Dhaka', 'Tangail', 'Delduar'),
  (6, 52, 416, 'Dhaka', 'Tangail', 'Dhanbari'),
  (6, 52, 408, 'Dhaka', 'Tangail', 'Ghatail'),
  (6, 52, 409, 'Dhaka', 'Tangail', 'Gopalpur'),
  (6, 52, 415, 'Dhaka', 'Tangail', 'Kalihati'),
  (6, 52, 410, 'Dhaka', 'Tangail', 'Madhupur'),
  (6, 52, 411, 'Dhaka', 'Tangail', 'Mirzapur'),
  (6, 52, 412, 'Dhaka', 'Tangail', 'Nagarpur'),
  (6, 52, 413, 'Dhaka', 'Tangail', 'Sakhipur'),
  (6, 52, 414, 'Dhaka', 'Tangail', 'Tangail Sadar'),
  (6, 53, 427, 'Dhaka', 'Kishoreganj', 'Austagram'),
  (6, 53, 426, 'Dhaka', 'Kishoreganj', 'Bajitpur'),
  (6, 53, 419, 'Dhaka', 'Kishoreganj', 'Bhairab'),
  (6, 53, 421, 'Dhaka', 'Kishoreganj', 'Hossainpur'),
  (6, 53, 417, 'Dhaka', 'Kishoreganj', 'Itna'),
  (6, 53, 425, 'Dhaka', 'Kishoreganj', 'Karimgonj'),
  (6, 53, 418, 'Dhaka', 'Kishoreganj', 'Katiadi'),
  (6, 53, 424, 'Dhaka', 'Kishoreganj', 'Kishoreganj Sadar'),
  (6, 53, 423, 'Dhaka', 'Kishoreganj', 'Kuliarchar'),
  (6, 53, 428, 'Dhaka', 'Kishoreganj', 'Mithamoin'),
  (6, 53, 429, 'Dhaka', 'Kishoreganj', 'Nikli'),
  (6, 53, 422, 'Dhaka', 'Kishoreganj', 'Pakundia'),
  (6, 53, 420, 'Dhaka', 'Kishoreganj', 'Tarail'),
  (6, 54, 435, 'Dhaka', 'Manikganj', 'Doulatpur'),
  (6, 54, 433, 'Dhaka', 'Manikganj', 'Gior'),
  (6, 54, 430, 'Dhaka', 'Manikganj', 'Harirampur'),
  (6, 54, 432, 'Dhaka', 'Manikganj', 'Manikganj Sadar'),
  (6, 54, 431, 'Dhaka', 'Manikganj', 'Saturia'),
  (6, 54, 434, 'Dhaka', 'Manikganj', 'Shibaloy'),
  (6, 54, 436, 'Dhaka', 'Manikganj', 'Singiar'),
  (6, 55, 437, 'Dhaka', 'Dhaka', 'Savar'),
  (6, 55, 438, 'Dhaka', 'Dhaka', 'Dhamrai'),
  (6, 55, 439, 'Dhaka', 'Dhaka', 'Keraniganj'),
  (6, 55, 440, 'Dhaka', 'Dhaka', 'Nawabganj'),
  (6, 55, 441, 'Dhaka', 'Dhaka', 'Dohar'),
  (6, 55, 575, 'Dhaka', 'Dhaka', 'Adabor'),
  (6, 55, 576, 'Dhaka', 'Dhaka', 'Badda'),
  (6, 55, 577, 'Dhaka', 'Dhaka', 'Bangshal'),
  (6, 55, 578, 'Dhaka', 'Dhaka', 'Biman Bandar'),
  (6, 55, 579, 'Dhaka', 'Dhaka', 'Cantonment'),
  (6, 55, 580, 'Dhaka', 'Dhaka', 'Chak Bazar'),
  (6, 55, 581, 'Dhaka', 'Dhaka', 'Dakshinkhan'),
  (6, 55, 582, 'Dhaka', 'Dhaka', 'Darus Salam'),
  (6, 55, 583, 'Dhaka', 'Dhaka', 'Demra'),
  (6, 55, 584, 'Dhaka', 'Dhaka', 'Dhanmondi'),
  (6, 55, 585, 'Dhaka', 'Dhaka', 'Gendaria'),
  (6, 55, 586, 'Dhaka', 'Dhaka', 'Gulshan'),
  (6, 55, 587, 'Dhaka', 'Dhaka', 'Hazaribagh'),
  (6, 55, 588, 'Dhaka', 'Dhaka', 'Jatrabari'),
  (6, 55, 589, 'Dhaka', 'Dhaka', 'Kadamtali'),
  (6, 55, 590, 'Dhaka', 'Dhaka', 'Kafrul'),
  (6, 55, 591, 'Dhaka', 'Dhaka', 'Kalabagan'),
  (6, 55, 592, 'Dhaka', 'Dhaka', 'Kamrangir Char'),
  (6, 55, 593, 'Dhaka', 'Dhaka', 'Khilgaon'),
  (6, 55, 594, 'Dhaka', 'Dhaka', 'Khilkhet'),
  (6, 55, 595, 'Dhaka', 'Dhaka', 'Kotwali'),
  (6, 55, 596, 'Dhaka', 'Dhaka', 'Lalbagh'),
  (6, 55, 597, 'Dhaka', 'Dhaka', 'Mirpur'),
  (6, 55, 598, 'Dhaka', 'Dhaka', 'Mohammadpur'),
  (6, 55, 599, 'Dhaka', 'Dhaka', 'Motijheel'),
  (6, 55, 600, 'Dhaka', 'Dhaka', 'New Market'),
  (6, 55, 601, 'Dhaka', 'Dhaka', 'Pallabi'),
  (6, 55, 602, 'Dhaka', 'Dhaka', 'Paltan'),
  (6, 55, 603, 'Dhaka', 'Dhaka', 'Ramna'),
  (6, 55, 604, 'Dhaka', 'Dhaka', 'Rampura'),
  (6, 55, 605, 'Dhaka', 'Dhaka', 'Sabujbag'),
  (6, 55, 606, 'Dhaka', 'Dhaka', 'Shah Ali'),
  (6, 55, 607, 'Dhaka', 'Dhaka', 'Shahbagh'),
  (6, 55, 608, 'Dhaka', 'Dhaka', 'Sher-e-Bangla Nagar'),
  (6, 55, 609, 'Dhaka', 'Dhaka', 'Shyampur'),
  (6, 55, 610, 'Dhaka', 'Dhaka', 'Sutrapur'),
  (6, 55, 611, 'Dhaka', 'Dhaka', 'Tejgaon'),
  (6, 55, 612, 'Dhaka', 'Dhaka', 'Tejgaon Industrial Area'),
  (6, 55, 613, 'Dhaka', 'Dhaka', 'Turag'),
  (6, 55, 614, 'Dhaka', 'Dhaka', 'Uttar Khan'),
  (6, 55, 615, 'Dhaka', 'Dhaka', 'Uttara'),
  (6, 55, 642, 'Dhaka', 'Dhaka', 'Ashulia'),
  (6, 55, 648, 'Dhaka', 'Dhaka', 'Shahjahanpur'),
  (6, 56, 446, 'Dhaka', 'Munshiganj', 'Gajaria'),
  (6, 56, 445, 'Dhaka', 'Munshiganj', 'Louhajanj'),
  (6, 56, 442, 'Dhaka', 'Munshiganj', 'Munshiganj Sadar'),
  (6, 56, 444, 'Dhaka', 'Munshiganj', 'Sirajdikhan'),
  (6, 56, 443, 'Dhaka', 'Munshiganj', 'Sreenagar'),
  (6, 56, 447, 'Dhaka', 'Munshiganj', 'Tongibari'),
  (6, 57, 451, 'Dhaka', 'Rajbari', 'Baliakandi'),
  (6, 57, 449, 'Dhaka', 'Rajbari', 'Goalanda'),
  (6, 57, 452, 'Dhaka', 'Rajbari', 'Kalukhali'),
  (6, 57, 450, 'Dhaka', 'Rajbari', 'Pangsa'),
  (6, 57, 448, 'Dhaka', 'Rajbari', 'Rajbari Sadar'),
  (6, 58, 566, 'Dhaka', 'Madaripur', 'Dasar'),
  (6, 58, 455, 'Dhaka', 'Madaripur', 'Kalkini'),
  (6, 58, 453, 'Dhaka', 'Madaripur', 'Madaripur Sadar'),
  (6, 58, 456, 'Dhaka', 'Madaripur', 'Rajoir'),
  (6, 58, 454, 'Dhaka', 'Madaripur', 'Shibchar'),
  (6, 59, 457, 'Dhaka', 'Gopalganj', 'Gopalganj Sadar'),
  (6, 59, 458, 'Dhaka', 'Gopalganj', 'Kashiani'),
  (6, 59, 460, 'Dhaka', 'Gopalganj', 'Kotalipara'),
  (6, 59, 461, 'Dhaka', 'Gopalganj', 'Muksudpur'),
  (6, 59, 459, 'Dhaka', 'Gopalganj', 'Tungipara'),
  (6, 60, 463, 'Dhaka', 'Faridpur', 'Alfadanga'),
  (6, 60, 467, 'Dhaka', 'Faridpur', 'Bhanga'),
  (6, 60, 464, 'Dhaka', 'Faridpur', 'Boalmari'),
  (6, 60, 468, 'Dhaka', 'Faridpur', 'Charbhadrasan'),
  (6, 60, 462, 'Dhaka', 'Faridpur', 'Faridpur Sadar'),
  (6, 60, 469, 'Dhaka', 'Faridpur', 'Madhukhali'),
  (6, 60, 466, 'Dhaka', 'Faridpur', 'Nagarkanda'),
  (6, 60, 465, 'Dhaka', 'Faridpur', 'Sadarpur'),
  (6, 60, 470, 'Dhaka', 'Faridpur', 'Saltha'),
  (7, 61, 474, 'Rangpur', 'Panchagarh', 'Atwari'),
  (7, 61, 473, 'Rangpur', 'Panchagarh', 'Boda'),
  (7, 61, 472, 'Rangpur', 'Panchagarh', 'Debiganj'),
  (7, 61, 471, 'Rangpur', 'Panchagarh', 'Panchagarh Sadar'),
  (7, 61, 475, 'Rangpur', 'Panchagarh', 'Tetulia'),
  (7, 62, 479, 'Rangpur', 'Dinajpur', 'Birampur'),
  (7, 62, 477, 'Rangpur', 'Dinajpur', 'Birganj'),
  (7, 62, 487, 'Rangpur', 'Dinajpur', 'Birol'),
  (7, 62, 481, 'Rangpur', 'Dinajpur', 'Bochaganj'),
  (7, 62, 488, 'Rangpur', 'Dinajpur', 'Chirirbandar'),
  (7, 62, 484, 'Rangpur', 'Dinajpur', 'Dinajpur Sadar'),
  (7, 62, 483, 'Rangpur', 'Dinajpur', 'Fulbari'),
  (7, 62, 478, 'Rangpur', 'Dinajpur', 'Ghoraghat'),
  (7, 62, 485, 'Rangpur', 'Dinajpur', 'Hakimpur'),
  (7, 62, 482, 'Rangpur', 'Dinajpur', 'Kaharol'),
  (7, 62, 486, 'Rangpur', 'Dinajpur', 'Khansama'),
  (7, 62, 476, 'Rangpur', 'Dinajpur', 'Nawabganj'),
  (7, 62, 480, 'Rangpur', 'Dinajpur', 'Parbatipur'),
  (7, 63, 493, 'Rangpur', 'Lalmonirhat', 'Aditmari'),
  (7, 63, 491, 'Rangpur', 'Lalmonirhat', 'Hatibandha'),
  (7, 63, 490, 'Rangpur', 'Lalmonirhat', 'Kaliganj'),
  (7, 63, 489, 'Rangpur', 'Lalmonirhat', 'Lalmonirhat Sadar'),
  (7, 63, 492, 'Rangpur', 'Lalmonirhat', 'Patgram'),
  (7, 64, 496, 'Rangpur', 'Nilphamari', 'Dimla'),
  (7, 64, 495, 'Rangpur', 'Nilphamari', 'Domar'),
  (7, 64, 497, 'Rangpur', 'Nilphamari', 'Jaldhaka'),
  (7, 64, 498, 'Rangpur', 'Nilphamari', 'Kishorganj'),
  (7, 64, 499, 'Rangpur', 'Nilphamari', 'Nilphamari Sadar'),
  (7, 64, 494, 'Rangpur', 'Nilphamari', 'Syedpur'),
  (7, 65, 501, 'Rangpur', 'Gaibandha', 'Gaibandha Sadar'),
  (7, 65, 504, 'Rangpur', 'Gaibandha', 'Gobindaganj'),
  (7, 65, 502, 'Rangpur', 'Gaibandha', 'Palashbari'),
  (7, 65, 506, 'Rangpur', 'Gaibandha', 'Phulchari'),
  (7, 65, 500, 'Rangpur', 'Gaibandha', 'Sadullapur'),
  (7, 65, 503, 'Rangpur', 'Gaibandha', 'Saghata'),
  (7, 65, 505, 'Rangpur', 'Gaibandha', 'Sundarganj'),
  (7, 66, 511, 'Rangpur', 'Thakurgaon', 'Baliadangi'),
  (7, 66, 510, 'Rangpur', 'Thakurgaon', 'Haripur'),
  (7, 66, 508, 'Rangpur', 'Thakurgaon', 'Pirganj'),
  (7, 66, 509, 'Rangpur', 'Thakurgaon', 'Ranisankail'),
  (7, 66, 507, 'Rangpur', 'Thakurgaon', 'Thakurgaon Sadar'),
  (7, 66, 572, 'Rangpur', 'Thakurgaon', 'Ruhia'),
  (7, 66, 573, 'Rangpur', 'Thakurgaon', 'Bhully'),
  (7, 67, 512, 'Rangpur', 'Rangpur', 'Rangpur Sadar'),
  (7, 67, 513, 'Rangpur', 'Rangpur', 'Gangachara'),
  (7, 67, 514, 'Rangpur', 'Rangpur', 'Taragonj'),
  (7, 67, 515, 'Rangpur', 'Rangpur', 'Badargonj'),
  (7, 67, 516, 'Rangpur', 'Rangpur', 'Mithapukur'),
  (7, 67, 517, 'Rangpur', 'Rangpur', 'Pirgonj'),
  (7, 67, 518, 'Rangpur', 'Rangpur', 'Kaunia'),
  (7, 67, 519, 'Rangpur', 'Rangpur', 'Pirgacha'),
  (7, 67, 637, 'Rangpur', 'Rangpur', 'Kotwali'),
  (7, 68, 520, 'Rangpur', 'Kurigram', 'Kurigram Sadar'),
  (7, 68, 521, 'Rangpur', 'Kurigram', 'Nageshwari'),
  (7, 68, 522, 'Rangpur', 'Kurigram', 'Bhurungamari'),
  (7, 68, 523, 'Rangpur', 'Kurigram', 'Phulbari'),
  (7, 68, 524, 'Rangpur', 'Kurigram', 'Rajarhat'),
  (7, 68, 525, 'Rangpur', 'Kurigram', 'Ulipur'),
  (7, 68, 526, 'Rangpur', 'Kurigram', 'Chilmari'),
  (7, 68, 527, 'Rangpur', 'Kurigram', 'Rowmari'),
  (7, 68, 528, 'Rangpur', 'Kurigram', 'Charrajibpur'),
  (8, 69, 533, 'Mymensingh', 'Sherpur', 'Jhenaigati'),
  (8, 69, 530, 'Mymensingh', 'Sherpur', 'Nalitabari'),
  (8, 69, 532, 'Mymensingh', 'Sherpur', 'Nokla'),
  (8, 69, 529, 'Mymensingh', 'Sherpur', 'Sherpur Sadar'),
  (8, 69, 531, 'Mymensingh', 'Sherpur', 'Sreebordi'),
  (8, 70, 536, 'Mymensingh', 'Mymensingh', 'Bhaluka'),
  (8, 70, 539, 'Mymensingh', 'Mymensingh', 'Dhobaura'),
  (8, 70, 534, 'Mymensingh', 'Mymensingh', 'Fulbaria'),
  (8, 70, 543, 'Mymensingh', 'Mymensingh', 'Gafargaon'),
  (8, 70, 542, 'Mymensingh', 'Mymensingh', 'Gouripur'),
  (8, 70, 541, 'Mymensingh', 'Mymensingh', 'Haluaghat'),
  (8, 70, 544, 'Mymensingh', 'Mymensingh', 'Iswarganj'),
  (8, 70, 537, 'Mymensingh', 'Mymensingh', 'Muktagacha'),
  (8, 70, 538, 'Mymensingh', 'Mymensingh', 'Mymensingh Sadar'),
  (8, 70, 545, 'Mymensingh', 'Mymensingh', 'Nandail'),
  (8, 70, 540, 'Mymensingh', 'Mymensingh', 'Phulpur'),
  (8, 70, 546, 'Mymensingh', 'Mymensingh', 'Tarakanda'),
  (8, 70, 535, 'Mymensingh', 'Mymensingh', 'Trishal'),
  (8, 70, 571, 'Mymensingh', 'Mymensingh', 'South Gafargaon'),
  (8, 71, 553, 'Mymensingh', 'Jamalpur', 'Bokshiganj'),
  (8, 71, 550, 'Mymensingh', 'Jamalpur', 'Dewangonj'),
  (8, 71, 549, 'Mymensingh', 'Jamalpur', 'Islampur'),
  (8, 71, 547, 'Mymensingh', 'Jamalpur', 'Jamalpur Sadar'),
  (8, 71, 552, 'Mymensingh', 'Jamalpur', 'Madarganj'),
  (8, 71, 548, 'Mymensingh', 'Jamalpur', 'Melandah'),
  (8, 71, 551, 'Mymensingh', 'Jamalpur', 'Sarishabari'),
  (8, 72, 554, 'Mymensingh', 'Netrokona', 'Barhatta'),
  (8, 72, 555, 'Mymensingh', 'Netrokona', 'Durgapur'),
  (8, 72, 556, 'Mymensingh', 'Netrokona', 'Kendua'),
  (8, 72, 557, 'Mymensingh', 'Netrokona', 'Atpara'),
  (8, 72, 558, 'Mymensingh', 'Netrokona', 'Madan'),
  (8, 72, 559, 'Mymensingh', 'Netrokona', 'Khaliajuri'),
  (8, 72, 560, 'Mymensingh', 'Netrokona', 'Kalmakanda'),
  (8, 72, 561, 'Mymensingh', 'Netrokona', 'Mohongonj'),
  (8, 72, 562, 'Mymensingh', 'Netrokona', 'Purbadhala'),
  (8, 72, 563, 'Mymensingh', 'Netrokona', 'Netrokona Sadar')
ON CONFLICT (thana_id) DO UPDATE SET
  division_id = EXCLUDED.division_id,
  district_id = EXCLUDED.district_id,
  division_name = EXCLUDED.division_name,
  district_name = EXCLUDED.district_name,
  thana_name = EXCLUDED.thana_name;

REVOKE ALL ON public.ba_delivery_location_ref
  FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public.ba_delivery_location_ref ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS division_id integer,
  ADD COLUMN IF NOT EXISTS district_id integer,
  ADD COLUMN IF NOT EXISTS thana_id integer;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.orders'::regclass
      AND conname = 'orders_delivery_location_complete_check'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_delivery_location_complete_check
      CHECK (
        (division_id IS NULL AND district_id IS NULL AND thana_id IS NULL)
        OR
        (division_id IS NOT NULL AND district_id IS NOT NULL AND thana_id IS NOT NULL)
      ) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.orders'::regclass
      AND conname = 'orders_delivery_location_ref_fk'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_delivery_location_ref_fk
      FOREIGN KEY (division_id, district_id, thana_id)
      REFERENCES public.ba_delivery_location_ref (division_id, district_id, thana_id)
      NOT VALID;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.ba_resolve_delivery_location(
  p_division_id integer,
  p_district_id integer,
  p_thana_id integer
)
RETURNS TABLE (
  division_name text,
  district_name text,
  thana_name text,
  delivery_zone text,
  delivery_charge numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  SELECT r.division_name, r.district_name, r.thana_name,
    CASE WHEN r.district_id = 55 THEN 'inside_dhaka' ELSE 'outside_dhaka' END,
    CASE WHEN r.district_id = 55 THEN 60::numeric ELSE 120::numeric END
  INTO division_name, district_name, thana_name, delivery_zone, delivery_charge
  FROM public.ba_delivery_location_ref r
  WHERE r.division_id = p_division_id
    AND r.district_id = p_district_id
    AND r.thana_id = p_thana_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_delivery_location';
  END IF;
  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.ba_shop_items_subtotal(p_items jsonb)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_item record;
  v_count integer := 0;
  v_subtotal numeric := 0;
  v_expected integer;
BEGIN
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_order_items';
  END IF;

  v_expected := jsonb_array_length(p_items);
  IF v_expected < 1 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_order_items';
  END IF;

  FOR v_item IN
    SELECT b.id, coalesce(b.sale_price, b.price) AS unit_price,
      (item.value->>'quantity')::integer AS quantity
    FROM jsonb_array_elements(p_items) AS item(value)
    JOIN public.books b ON b.id = (item.value->>'book_id')::uuid
    ORDER BY b.id
    FOR UPDATE OF b
  LOOP
    IF v_item.quantity IS NULL OR v_item.quantity < 1 THEN
      RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_order_quantity';
    END IF;
    v_subtotal := v_subtotal + v_item.unit_price * v_item.quantity;
    v_count := v_count + 1;
  END LOOP;

  IF v_count <> v_expected THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_order_items';
  END IF;

  RETURN v_subtotal;
END;
$$;

CREATE OR REPLACE FUNCTION public.ba_apply_shop_delivery_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ids jsonb;
  v_location record;
  v_subtotal numeric;
BEGIN
  IF current_setting('app.ba_shop_delivery_guard', true) IS DISTINCT FROM 'on' THEN
    RETURN NEW;
  END IF;

  v_ids := current_setting('app.ba_shop_delivery_ids', true)::jsonb;
  SELECT * INTO v_location
  FROM public.ba_resolve_delivery_location(
    (v_ids->>'division_id')::integer,
    (v_ids->>'district_id')::integer,
    (v_ids->>'thana_id')::integer
  );
  v_subtotal := current_setting('app.ba_shop_delivery_subtotal', true)::numeric;

  IF v_subtotal IS NULL OR v_subtotal < 0 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_order_subtotal';
  END IF;

  NEW.division_id := (v_ids->>'division_id')::integer;
  NEW.district_id := (v_ids->>'district_id')::integer;
  NEW.thana_id := (v_ids->>'thana_id')::integer;
  NEW.division := v_location.division_name;
  NEW.district := v_location.district_name;
  NEW.thana := v_location.thana_name;
  NEW.delivery_zone := v_location.delivery_zone;
  NEW.delivery_charge := v_location.delivery_charge;
  NEW.subtotal := v_subtotal;
  NEW.total_amount := v_subtotal + v_location.delivery_charge;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS ba_shop_delivery_guard ON public.orders;
CREATE TRIGGER ba_shop_delivery_guard
BEFORE INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.ba_apply_shop_delivery_guard();

DO $$
BEGIN
  IF to_regprocedure(
    'public.create_shop_order(text,text,text,text,text,text,text,text,jsonb,numeric,numeric,text,text)'
  ) IS NULL THEN
    RAISE EXCEPTION 'Expected deployed create_shop_order signature was not found';
  END IF;
  IF to_regprocedure(
    'public.create_shop_order_items(text,text,text,text,text,text,text,text,jsonb,numeric,text)'
  ) IS NULL THEN
    RAISE EXCEPTION 'Expected deployed create_shop_order_items signature was not found';
  END IF;
  IF to_regprocedure('public.create_shop_order(jsonb)') IS NOT NULL
     OR to_regprocedure('public.create_shop_order_items(jsonb)') IS NOT NULL THEN
    RAISE EXCEPTION 'Unexpected JSONB RPC overload already exists';
  END IF;
  IF to_regprocedure(
    'public.ba_create_shop_order_unvalidated_20261227(text,text,text,text,text,text,text,text,jsonb,numeric,numeric,text,text)'
  ) IS NOT NULL OR to_regprocedure(
    'public.ba_create_shop_order_items_unvalidated_20261227(text,text,text,text,text,text,text,text,jsonb,numeric,text)'
  ) IS NOT NULL THEN
    RAISE EXCEPTION 'A guarded RPC migration name already exists';
  END IF;

  ALTER FUNCTION public.create_shop_order(
    text,text,text,text,text,text,text,text,jsonb,numeric,numeric,text,text
  ) RENAME TO ba_create_shop_order_unvalidated_20261227;
  ALTER FUNCTION public.create_shop_order_items(
    text,text,text,text,text,text,text,text,jsonb,numeric,text
  ) RENAME TO ba_create_shop_order_items_unvalidated_20261227;
END;
$$;

REVOKE ALL ON FUNCTION public.ba_create_shop_order_unvalidated_20261227(
  text,text,text,text,text,text,text,text,jsonb,numeric,numeric,text,text
) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.ba_create_shop_order_items_unvalidated_20261227(
  text,text,text,text,text,text,text,text,jsonb,numeric,text
) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.ba_resolve_delivery_location(integer,integer,integer)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.ba_shop_items_subtotal(jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.ba_apply_shop_delivery_guard()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.create_shop_order(
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text,
  p_shipping_address text,
  p_city text,
  p_postal_code text,
  p_payment_method text,
  p_transaction_id text,
  p_items jsonb,
  p_subtotal numeric,
  p_division_id integer,
  p_district_id integer,
  p_thana_id integer,
  p_delivery_charge numeric DEFAULT 0,
  p_delivery_zone text DEFAULT 'inside_dhaka',
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_location record;
  v_subtotal numeric;
  v_result jsonb;
BEGIN
  SELECT * INTO v_location
  FROM public.ba_resolve_delivery_location(p_division_id, p_district_id, p_thana_id);
  v_subtotal := public.ba_shop_items_subtotal(p_items);
  PERFORM set_config('app.ba_shop_delivery_guard', 'on', true);
  PERFORM set_config('app.ba_shop_delivery_ids',
    jsonb_build_object('division_id', p_division_id, 'district_id', p_district_id,
      'thana_id', p_thana_id)::text, true);
  PERFORM set_config('app.ba_shop_delivery_subtotal', v_subtotal::text, true);

  v_result := public.ba_create_shop_order_unvalidated_20261227(
    p_customer_name, p_customer_phone, p_customer_email, p_shipping_address,
    p_city, p_postal_code, p_payment_method, p_transaction_id, p_items,
    v_subtotal, v_location.delivery_charge, v_location.delivery_zone, p_notes
  );

  PERFORM set_config('app.ba_shop_delivery_guard', 'off', true);
  PERFORM set_config('app.ba_shop_delivery_ids', '', true);
  PERFORM set_config('app.ba_shop_delivery_subtotal', '', true);
  RETURN v_result;
END;
$$;

CREATE FUNCTION public.create_shop_order_items(
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text,
  p_shipping_address text,
  p_city text,
  p_postal_code text,
  p_payment_method text,
  p_transaction_id text,
  p_items jsonb,
  p_total_amount numeric,
  p_division_id integer,
  p_district_id integer,
  p_thana_id integer,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_location record;
  v_subtotal numeric;
  v_result jsonb;
BEGIN
  SELECT * INTO v_location
  FROM public.ba_resolve_delivery_location(p_division_id, p_district_id, p_thana_id);
  v_subtotal := public.ba_shop_items_subtotal(p_items);
  PERFORM set_config('app.ba_shop_delivery_guard', 'on', true);
  PERFORM set_config('app.ba_shop_delivery_ids',
    jsonb_build_object('division_id', p_division_id, 'district_id', p_district_id,
      'thana_id', p_thana_id)::text, true);
  PERFORM set_config('app.ba_shop_delivery_subtotal', v_subtotal::text, true);

  v_result := public.ba_create_shop_order_items_unvalidated_20261227(
    p_customer_name, p_customer_phone, p_customer_email, p_shipping_address,
    p_city, p_postal_code, p_payment_method, p_transaction_id, p_items,
    v_subtotal + v_location.delivery_charge, p_notes
  );

  PERFORM set_config('app.ba_shop_delivery_guard', 'off', true);
  PERFORM set_config('app.ba_shop_delivery_ids', '', true);
  PERFORM set_config('app.ba_shop_delivery_subtotal', '', true);
  RETURN v_result;
END;
$$;

-- The Pages Functions call PostgREST with {"payload": ...}. Keep that public
-- wire contract while validating IDs and resolving slugs inside PostgreSQL.
CREATE FUNCTION public.create_shop_order(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_customer jsonb := coalesce(payload->'customer', payload);
  v_division_id integer;
  v_district_id integer;
  v_thana_id integer;
  v_quantity integer;
  v_book_id uuid;
  v_location record;
  v_shipping_address text;
BEGIN
  IF payload IS NULL OR jsonb_typeof(payload) <> 'object' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_order_payload';
  END IF;
  IF coalesce(payload->>'option_type', payload->>'copy_type', 'new') <> 'new'
     OR nullif(payload->>'used_copy_id', '') IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'unsupported_used_copy';
  END IF;

  v_division_id := coalesce(nullif(v_customer->>'division_id', '')::integer,
    nullif(payload->>'division_id', '')::integer);
  v_district_id := coalesce(nullif(v_customer->>'district_id', '')::integer,
    nullif(payload->>'district_id', '')::integer);
  v_thana_id := coalesce(nullif(v_customer->>'thana_id', '')::integer,
    nullif(payload->>'thana_id', '')::integer);
  SELECT * INTO v_location
  FROM public.ba_resolve_delivery_location(v_division_id, v_district_id, v_thana_id);
  v_shipping_address := concat_ws(', ',
    nullif(btrim(coalesce(v_customer->>'address', payload->>'address')), ''),
    nullif(btrim(coalesce(v_customer->>'address_detail', payload->>'address_detail')), '')
  );

  SELECT b.id INTO v_book_id
  FROM public.books b
  WHERE b.slug = nullif(payload->>'slug', '');
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'order_book_not_found';
  END IF;

  v_quantity := coalesce(nullif(payload->>'quantity', '')::integer, 1);
  IF v_quantity < 1 OR v_quantity > 99 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_order_quantity';
  END IF;

  RETURN public.create_shop_order(
    coalesce(v_customer->>'name', payload->>'name'),
    coalesce(v_customer->>'phone', payload->>'phone'),
    nullif(coalesce(v_customer->>'email', payload->>'email'), ''),
    v_shipping_address,
    v_location.district_name,
    nullif(coalesce(v_customer->>'postal_code', payload->>'postal_code'), ''),
    coalesce(payload->>'payment_method', ''),
    nullif(coalesce(payload->>'payment_reference', payload->>'transaction_id'), ''),
    jsonb_build_array(jsonb_build_object('book_id', v_book_id, 'quantity', v_quantity)),
    0,
    v_division_id,
    v_district_id,
    v_thana_id,
    0,
    'inside_dhaka',
    nullif(payload->>'notes', '')
  );
END;
$$;

CREATE FUNCTION public.create_shop_order_items(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_customer jsonb := coalesce(payload->'customer', payload);
  v_input_items jsonb := payload->'items';
  v_items jsonb := '[]'::jsonb;
  v_item jsonb;
  v_slug text;
  v_copy_type text;
  v_quantity integer;
  v_book_id uuid;
  v_count integer := 0;
  v_division_id integer;
  v_district_id integer;
  v_thana_id integer;
  v_location record;
  v_shipping_address text;
BEGIN
  IF payload IS NULL OR jsonb_typeof(payload) <> 'object'
     OR jsonb_typeof(v_input_items) <> 'array' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_order_payload';
  END IF;
  IF jsonb_array_length(v_input_items) < 1 OR jsonb_array_length(v_input_items) > 50 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_order_items';
  END IF;

  v_division_id := coalesce(nullif(v_customer->>'division_id', '')::integer,
    nullif(payload->>'division_id', '')::integer);
  v_district_id := coalesce(nullif(v_customer->>'district_id', '')::integer,
    nullif(payload->>'district_id', '')::integer);
  v_thana_id := coalesce(nullif(v_customer->>'thana_id', '')::integer,
    nullif(payload->>'thana_id', '')::integer);
  SELECT * INTO v_location
  FROM public.ba_resolve_delivery_location(v_division_id, v_district_id, v_thana_id);
  v_shipping_address := concat_ws(', ',
    nullif(btrim(coalesce(v_customer->>'address', payload->>'address')), ''),
    nullif(btrim(coalesce(v_customer->>'address_detail', payload->>'address_detail')), '')
  );

  FOR v_item IN SELECT value FROM jsonb_array_elements(v_input_items) AS items(value)
  LOOP
    v_copy_type := coalesce(v_item->>'copy_type', v_item->>'option_type', 'new');
    IF v_copy_type <> 'new' OR nullif(v_item->>'used_copy_id', '') IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'unsupported_used_copy';
    END IF;

    v_slug := nullif(v_item->>'slug', '');
    v_quantity := coalesce(nullif(v_item->>'quantity', '')::integer, 1);
    IF v_slug IS NULL OR v_quantity < 1 OR v_quantity > 99 THEN
      RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_order_item';
    END IF;

    SELECT b.id INTO v_book_id
    FROM public.books b
    WHERE b.slug = v_slug;
    IF NOT FOUND THEN
      RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'order_book_not_found';
    END IF;

    v_items := v_items || jsonb_build_array(
      jsonb_build_object('book_id', v_book_id, 'quantity', v_quantity)
    );
    v_count := v_count + 1;
  END LOOP;

  IF v_count <> jsonb_array_length(v_input_items) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid_order_items';
  END IF;

  RETURN public.create_shop_order_items(
    coalesce(v_customer->>'name', payload->>'name'),
    coalesce(v_customer->>'phone', payload->>'phone'),
    nullif(coalesce(v_customer->>'email', payload->>'email'), ''),
    v_shipping_address,
    v_location.district_name,
    nullif(coalesce(v_customer->>'postal_code', payload->>'postal_code'), ''),
    coalesce(payload->>'payment_method', ''),
    nullif(coalesce(payload->>'payment_reference', payload->>'transaction_id'), ''),
    v_items,
    0,
    v_division_id,
    v_district_id,
    v_thana_id,
    nullif(payload->>'notes', '')
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_shop_order(
  text,text,text,text,text,text,text,text,jsonb,numeric,integer,integer,integer,numeric,text,text
) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_shop_order_items(
  text,text,text,text,text,text,text,text,jsonb,numeric,integer,integer,integer,text
) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_shop_order(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_shop_order_items(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_shop_order(
  text,text,text,text,text,text,text,text,jsonb,numeric,integer,integer,integer,numeric,text,text
) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_shop_order_items(
  text,text,text,text,text,text,text,text,jsonb,numeric,integer,integer,integer,text
) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_shop_order(jsonb)
  TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_shop_order_items(jsonb)
  TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;

-- Verification queries (run manually after applying; none are run by this repo):
-- SELECT count(*) AS seeded_thana_rows FROM public.ba_delivery_location_ref;
-- Expected: 576.
-- SELECT division_name, district_name, thana_name, delivery_zone, delivery_charge
-- FROM public.ba_resolve_delivery_location(6, 55, 437);
-- Expected: division=Dhaka, district=Dhaka, thana=Savar,
-- inside_dhaka, 60.
-- SELECT * FROM public.ba_resolve_delivery_location(6, 55, 999999);
-- Expected: invalid_delivery_location.
-- SELECT * FROM public.ba_resolve_delivery_location(1, 55, 437);
-- Expected: invalid_delivery_location (valid IDs, invalid division cascade).
--
-- Rollback smoke test: use a real in-stock book slug and unique phone numbers.
-- BEGIN;
-- SELECT public.create_shop_order(payload => jsonb_build_object(
--   'slug', 'REPLACE_WITH_AVAILABLE_BOOK_SLUG', 'option_type', 'new',
--   'name', 'Rollback Test', 'phone', '01700000000',
--   'email', 'rollback-test@example.test', 'address', 'Test address',
--   'address_detail', 'Unit 4B, test building',
--   'division_id', 6, 'district_id', 55, 'thana_id', 437,
--   'quantity', 1, 'payment_method', 'cod', 'payment_reference', NULL,
--   'delivery_charge', 99999, 'delivery_zone', 'outside_dhaka'
-- ));
-- Verify the created order has server-priced subtotal, delivery_charge=60,
-- delivery_zone='inside_dhaka', canonical location IDs/names, and shipping
-- address 'Test address, Unit 4B, test building'; then ROLLBACK.
-- The test intentionally submits a false client fee/zone.
-- SELECT public.create_shop_order_items(payload => jsonb_build_object(
--   'customer', jsonb_build_object(
--     'name', 'Rollback Test', 'phone', '01700000001',
--     'email', 'rollback-test@example.test', 'address', 'Test address',
--     'address_detail', 'Unit 4B, test building',
--     'division_id', 6, 'district_id', 55, 'thana_id', 437
--   ),
--   'items', jsonb_build_array(jsonb_build_object(
--     'slug', 'REPLACE_WITH_AVAILABLE_BOOK_SLUG', 'quantity', 1, 'copy_type', 'new'
--   )),
--   'payment_method', 'cod', 'payment_reference', NULL,
--   'total_amount', 0, 'delivery_zone', 'outside_dhaka'
-- ));
-- Verify its persisted total_amount is server-derived, then ROLLBACK.
--
-- Functional rollback (preserves the new ID columns and reference rows so any
-- orders created after deployment retain their location data):
-- BEGIN;
-- DROP FUNCTION IF EXISTS public.create_shop_order(jsonb);
-- DROP FUNCTION IF EXISTS public.create_shop_order_items(jsonb);
-- DROP TRIGGER IF EXISTS ba_shop_delivery_guard ON public.orders;
-- DROP FUNCTION IF EXISTS public.create_shop_order(
--   text,text,text,text,text,text,text,text,jsonb,numeric,integer,integer,integer,numeric,text,text
-- );
-- DROP FUNCTION IF EXISTS public.create_shop_order_items(
--   text,text,text,text,text,text,text,text,jsonb,numeric,integer,integer,integer,text
-- );
-- ALTER FUNCTION public.ba_create_shop_order_unvalidated_20261227(
--   text,text,text,text,text,text,text,text,jsonb,numeric,numeric,text,text
-- ) RENAME TO create_shop_order;
-- ALTER FUNCTION public.ba_create_shop_order_items_unvalidated_20261227(
--   text,text,text,text,text,text,text,text,jsonb,numeric,text
-- ) RENAME TO create_shop_order_items;
-- GRANT EXECUTE ON FUNCTION public.create_shop_order(
--   text,text,text,text,text,text,text,text,jsonb,numeric,numeric,text,text
-- ) TO anon, authenticated, service_role;
-- GRANT EXECUTE ON FUNCTION public.create_shop_order_items(
--   text,text,text,text,text,text,text,text,jsonb,numeric,text
-- ) TO anon, authenticated, service_role;
-- DROP FUNCTION IF EXISTS public.ba_apply_shop_delivery_guard();
-- DROP FUNCTION IF EXISTS public.ba_shop_items_subtotal(jsonb);
-- DROP FUNCTION IF EXISTS public.ba_resolve_delivery_location(integer,integer,integer);
-- NOTIFY pgrst, 'reload schema';
-- COMMIT;
