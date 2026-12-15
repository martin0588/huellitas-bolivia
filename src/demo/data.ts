// Datos de ejemplo compartidos por el servidor sin MySQL y la demo del navegador.
export const demoUsers: any[] = [
  { id: 1, username: 'admin', role: 'Administrador', full_name: 'Admin Principal', email: 'admin@huellitas.com', profile_pic: 'https://ui-avatars.com/api/?name=Admin+Principal&background=f59e0b&color=fff' },
  { id: 2, username: 'vet', role: 'Veterinario', full_name: 'Dr. Vet', email: 'vet@huellitas.com', profile_pic: 'https://ui-avatars.com/api/?name=Dr+Vet&background=14b8a6&color=fff' },
  { id: 3, username: 'vol', role: 'Voluntario', full_name: 'Voluntario 1', email: 'vol@huellitas.com', profile_pic: 'https://ui-avatars.com/api/?name=Voluntario+1&background=8b5cf6&color=fff' },
  { id: 4, username: 'adopt', role: 'Adoptante', full_name: 'Juan Perez', email: 'juan@gmail.com', profile_pic: 'https://ui-avatars.com/api/?name=Juan+Perez&background=f43f5e&color=fff' }
];
export const demoPets = [
  { id: 1, name: 'Luna', species: 'Perro', breed: 'Golden Retriever', age: 2, status: 'Disponible', image_url: 'https://images.unsplash.com/photo-1552053831-71594a27632d?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Sana, vacunas al día. Muy juguetona y cariñosa.' },
  { id: 2, name: 'Milo', species: 'Gato', breed: 'Mestizo', age: 1, status: 'Disponible', image_url: 'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Desparasitado. Le encanta dormir al sol.' },
  { id: 3, name: 'Bella', species: 'Perro', breed: 'Pug', age: 3, status: 'En Tratamiento', image_url: 'https://images.unsplash.com/photo-1517849845537-4d257902454a?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'En tratamiento por alergia en la piel. Requiere dieta especial.' },
  { id: 4, name: 'Simba', species: 'Gato', breed: 'Persa', age: 4, status: 'Disponible', image_url: 'https://images.unsplash.com/photo-1513360371669-4adf3dd7dff8?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Tranquilo y muy peludo. Necesita cepillado diario.' },
  { id: 5, name: 'Rocky', species: 'Perro', breed: 'Bulldog Francés', age: 2, status: 'Adoptado', image_url: 'https://images.unsplash.com/photo-1583337130417-3346a1be7dee?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Saludable. Adoptado por la familia Perez.' },
  { id: 6, name: 'Nala', species: 'Gato', breed: 'Siamés', age: 1, status: 'En Proceso', image_url: 'https://images.unsplash.com/photo-1513245543132-31f507417b26?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Muy vocal y activa. Esperando confirmación de adopción.' },
  { id: 7, name: 'Max', species: 'Perro', breed: 'Pastor Alemán', age: 5, status: 'Disponible', image_url: 'https://images.unsplash.com/photo-1589965716319-4a041b58fa8a?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Entrenado y obediente. Ideal para espacios grandes.' },
  { id: 8, name: 'Coco', species: 'Conejo', breed: 'Enano', age: 1, status: 'Disponible', image_url: 'https://images.unsplash.com/photo-1585110396000-c9fd4e4e325c?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Saludable. Come mucho heno.' },
  { id: 9, name: 'Kira', species: 'Perro', breed: 'Husky Siberiano', age: 2, status: 'Disponible', image_url: 'https://images.unsplash.com/photo-1605568420105-440fa10f1e54?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Mucha energía. Necesita ejercicio diario.' },
  { id: 10, name: 'Oliver', species: 'Gato', breed: 'Mestizo', age: 2, status: 'Disponible', image_url: 'https://images.unsplash.com/photo-1573865526739-10659fec78a5?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Rescatado de la calle. Un poco tímido pero amoroso.' },
  { id: 11, name: 'Toby', species: 'Perro', breed: 'Beagle', age: 3, status: 'Disponible', image_url: 'https://images.unsplash.com/photo-1537151608804-ea6f11840eb3?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Excelente olfato, muy curioso.' },
  { id: 12, name: 'Mia', species: 'Gato', breed: 'Angora', age: 2, status: 'En Tratamiento', image_url: 'https://images.unsplash.com/photo-1511044568932-338cba0ad803?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Recuperándose de una infección ocular.' },
  { id: 13, name: 'Zeus', species: 'Perro', breed: 'Doberman', age: 4, status: 'Disponible', image_url: 'https://images.unsplash.com/photo-1611003228941-98852ba62227?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Protector y leal. Requiere dueño con experiencia.' },
  { id: 14, name: 'Chloe', species: 'Gato', breed: 'Mestizo', age: 1, status: 'Disponible', image_url: 'https://images.unsplash.com/photo-1543852786-1cf6624b9987?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Muy juguetona, le encantan los ratones de juguete.' },
  { id: 15, name: 'Bruno', species: 'Perro', breed: 'Labrador', age: 6, status: 'Disponible', image_url: 'https://images.unsplash.com/photo-1599561046222-a4eb0bc882f9?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Perro mayor, muy tranquilo y amoroso.' }
];
export const demoAdoptions: any[] = [
  { id: 1, pet_id: 5, user_id: 4, status: 'Aprobado', request_date: new Date().toISOString() },
  { id: 2, pet_id: 6, user_id: 4, status: 'Pendiente', request_date: new Date().toISOString() }
];
export const demoNotifications: any[] = [
  { id: 1, title: 'Bienvenido', message: 'Gracias por unirte a Huellitas Bolivia.', date: new Date().toISOString() }
];
export const demoMedicalRecords: any[] = [
  { id: 1, pet_id: 3, vet_id: 2, date: new Date().toISOString(), description: 'Revisión por alergia en la piel', treatment: 'Crema tópica y dieta especial' }
];
export const demoFollowUps: any[] = [
  { id: 1, adoption_id: 1, date: new Date().toISOString(), notes: 'La familia envió fotos, el perrito se adaptó excelente.', status: 'Excelente' }
];
