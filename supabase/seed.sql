-- UET Mardan: spots shown on the map. Capacities and map positions are ESTIMATES; edit them to match the real campus.
-- map_x / map_y are percentages of the map (0-100, from the top-left corner).
insert into public.spots(slug,name,name_ur,category,description,capacity,map_x,map_y) values
 ('admin-office','Admin / Fee Office','ایڈمن / فیس آفس','service','Fee, transcripts, certificates',30,30,74),
 ('parking','Parking','پارکنگ','parking','Bike and car parking',250,12,86),
 ('cafeteria','Cafeteria','کیفے ٹیریا','food','Fast food and drinks',120,52,62),
 ('print-shop','Print & Photocopy Shop','پرنٹ اور فوٹو کاپی شاپ','service','Printing, photocopy, stationery',15,68,82),
 ('mosque','Mosque / Prayer Area','مسجد / نماز کی جگہ','facility','Prayer area',150,86,62),
 ('central-library','Central Library','مرکزی لائبریری','study','Reading hall and books',200,52,30),
 ('digital-library','Digital Library','ڈیجیٹل لائبریری','study','HEC digital library computers',30,72,36),
 ('computer-labs','Computer Labs','کمپیوٹر لیبز','lab','Programming and networking labs',80,34,40),
 ('software-dept','Software Dept','شعبۂ سافٹ ویئر','academic','Software engineering classrooms',150,14,22),
 ('electrical-dept','Electrical Dept','شعبۂ الیکٹریکل','academic','Electrical engineering classrooms',150,32,14),
 ('telecom-dept','Telecom Dept','شعبۂ ٹیلی کام','academic','Telecommunication classrooms',120,12,50),
 ('hostels','Hostels','ہاسٹلز','residential','Student hostels',300,88,18)
on conflict (slug) do update set
  name = excluded.name, name_ur = excluded.name_ur, category = excluded.category,
  description = excluded.description, capacity = excluded.capacity, map_x = excluded.map_x, map_y = excluded.map_y;

-- Rough real-map position, only for spots that have none yet (an admin's placements are never overwritten).
-- Starts around the UET Mardan pin on Google Maps (34.1990191, 72.0197985); drag each spot onto its building in Admin > Place spots on the map.
update public.spots set
  lat = 34.1990191 + (50 - map_y) * 0.00004,
  lng = 72.0197985 + (map_x - 50) * 0.000048
where lat is null or lng is null;

-- remove places that are not part of UET Mardan's list (this also removes their check-ins)
delete from public.spots where slug not in (
  'admin-office','parking','cafeteria','print-shop','mosque','central-library',
  'digital-library','computer-labs','software-dept','electrical-dept','telecom-dept','hostels');
