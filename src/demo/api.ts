import type { Role } from '../types';
import { demoAdoptions, demoFollowUps, demoMedicalRecords, demoNotifications, demoPets, demoUsers } from './data';

// API simulada para la demo publicada: todo vive en memoria y se reinicia al recargar.
export const DEMO_PASSWORD = '123';
export const DEMO_CODE = '123456';

let users: any[] = demoUsers.map(u => ({ ...u, password: DEMO_PASSWORD, active: true }));
const pets: any[] = [...demoPets];
const adoptions: any[] = [...demoAdoptions];
const records: any[] = [...demoMedicalRecords];
const followUps: any[] = [...demoFollowUps];
let notifications: any[] = [...demoNotifications];

let lastId = 1000;
const nextId = () => ++lastId;
const now = () => new Date().toISOString();
const reply = (data: unknown, status = 200) => Response.json(data, { status });
const ok = (extra = {}) => reply({ success: true, ...extra });
const fail = (status: number, message: string) => reply({ success: false, message }, status);
const publicUser = ({ password, verified, ...user }: any) => user;
const newest = (list: any[]) => [...list].sort((a, b) => b.date.localeCompare(a.date));
const avatar = (name: string) => `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=f43f5e&color=fff`;

const ADMIN: Role[] = ['Administrador'];
const STAFF: Role[] = ['Administrador', 'Veterinario', 'Voluntario'];
const COORDINATORS: Role[] = ['Administrador', 'Voluntario'];
const MEDICAL: Role[] = ['Administrador', 'Veterinario'];

export async function demoFetch(url: string, options: RequestInit, token: string | null): Promise<Response> {
  const body = options.body ? JSON.parse(String(options.body)) : {};
  const [resource, idText, action] = url.replace('/api/', '').split('/');
  const id = Number(idText);
  const route = [options.method ?? 'GET', resource, idText && ':id', action].filter(Boolean).join(' ');

  switch (route) {
    case 'POST login': {
      const user = users.find(u => u.username === body.username && u.password === body.password);
      if (!user) return fail(401, 'Credenciales inválidas');
      if (!user.active) return fail(403, 'Tu cuenta está desactivada');
      if (user.verified === false) {
        return reply({ success: false, needsVerification: true, email: user.email }, 403);
      }
      return ok({ token: String(user.id), user: publicUser(user) });
    }
    case 'POST register':
      if (users.some(u => u.username === body.username)) return fail(400, 'El usuario ya existe');
      users.push({ ...body, id: nextId(), role: 'Adoptante', profile_pic: avatar(body.full_name), active: true, verified: false });
      return ok({ needsVerification: true, email: body.email });
    case 'POST verify-email':
    case 'POST reset-password': {
      const user = users.find(u => u.email === body.email);
      if (!user || body.code !== DEMO_CODE) return fail(400, 'Código incorrecto o expirado');
      user.verified = true;
      if (body.password) user.password = body.password;
      return ok({ message: 'Listo. Ya puedes iniciar sesión.' });
    }
    case 'POST forgot-password':
      return ok({ message: `Demo: no se envían correos. Usa el código ${DEMO_CODE}.` });
  }

  const current = users.find(u => u.id === Number(token) && u.active);
  if (!current) return fail(401, 'Inicia sesión para continuar');
  const can = (roles: Role[]) => roles.includes(current.role);
  const denied = () => fail(403, 'No tienes permiso para esta acción');
  const user = users.find(u => u.id === id);
  const pet = pets.find(p => p.id === id);

  switch (route) {
    case 'GET me':
      return reply(publicUser(current));
    case 'GET users':
      return can(STAFF) ? reply(users.map(publicUser)) : denied();
    case 'GET users :id':
      return user ? reply(publicUser(user)) : fail(404, 'Usuario no encontrado');
    case 'POST users': {
      if (!can(ADMIN)) return denied();
      const newId = nextId();
      const created = {
        ...body, id: newId, username: `${body.full_name.toLowerCase().replace(/\s+/g, '_')}_${newId}`,
        password: DEMO_PASSWORD, profile_pic: avatar(body.full_name), active: true,
      };
      users.push(created);
      return reply({ ...publicUser(created), temporaryPassword: DEMO_PASSWORD }, 201);
    }
    case 'PUT users :id': {
      const allowed = current === user || can(ADMIN) || (current.role === 'Voluntario' && user?.role === 'Adoptante');
      if (!user || !allowed) return denied();
      Object.assign(user, { full_name: body.full_name, email: body.email, profile_pic: body.profile_pic });
      return ok({ user: publicUser(user) });
    }
    case 'DELETE users :id':
    case 'PUT users :id role':
    case 'PUT users :id status':
      if (!can(ADMIN) || !user) return denied();
      if (user === current) return fail(400, 'No puedes hacer esto con tu propia cuenta');
      if (route.startsWith('DELETE')) {
        if (adoptions.some(a => a.user_id === id) || records.some(r => r.vet_id === id)) {
          return fail(409, 'El usuario tiene registros asociados. Desactívalo en su lugar.');
        }
        users = users.filter(u => u !== user);
      } else if (action === 'role') user.role = body.role;
      else user.active = body.active;
      return ok();
    case 'PUT users :id reset-password':
      if (!can(ADMIN) || !user) return denied();
      user.password = DEMO_PASSWORD;
      return ok({ temporaryPassword: DEMO_PASSWORD });

    case 'GET pets':
      return reply(pets);
    case 'POST pets':
      if (!can(COORDINATORS)) return denied();
      pets.unshift({
        ...body, id: nextId(), age: Number(body.age), status: 'Disponible', vet_notes: 'Sin notas aún.',
        image_url: body.image_url || 'https://images.unsplash.com/photo-1543466835-00a7907e9de1?auto=format&fit=crop&q=80&w=600&h=400',
      });
      return ok();
    case 'PUT pets :id':
    case 'PUT pets :id status':
    case 'PUT pets :id notes':
      if (!pet || !can(action === 'notes' ? MEDICAL : COORDINATORS)) return denied();
      pets[pets.indexOf(pet)] = { ...pet, ...body, id };
      return ok();
    case 'GET pets :id medical':
      return reply(newest(records.filter(r => r.pet_id === id)));
    case 'POST pets :id medical':
      if (!can(MEDICAL)) return denied();
      records.push({ ...body, id: nextId(), pet_id: id, vet_id: current.id, date: now() });
      return ok();

    case 'GET adoptions':
      return reply(adoptions.filter(a => current.role !== 'Adoptante' || a.user_id === current.id).map(a => {
        const owner = users.find(u => u.id === a.user_id);
        return { ...a, pet_name: pets.find(p => p.id === a.pet_id)?.name, user_name: owner?.full_name, user_active: owner?.active };
      }));
    case 'POST adoptions': {
      const wanted = pets.find(p => p.id === body.pet_id);
      if (wanted?.status !== 'Disponible') return fail(409, 'La mascota ya no está disponible');
      wanted.status = 'En Proceso';
      adoptions.push({ id: nextId(), pet_id: wanted.id, user_id: current.id, status: 'Pendiente', request_date: now() });
      return ok();
    }
    case 'PUT adoptions :id status': {
      const request = adoptions.find(a => a.id === id);
      if (!request || !can(ADMIN)) return denied();
      request.status = body.status;
      const requested = pets.find(p => p.id === request.pet_id);
      if (requested) requested.status = body.status === 'Aprobado' ? 'Adoptado' : 'Disponible';
      return ok();
    }
    case 'GET adoptions :id followups':
      return reply(newest(followUps.filter(f => f.adoption_id === id)));
    case 'POST adoptions :id followups':
      followUps.push({ ...body, id: nextId(), adoption_id: id, date: now() });
      return ok();

    case 'GET notifications':
      return reply(newest(notifications));
    case 'POST notifications':
      notifications.push({ ...body, id: nextId(), date: now() });
      return ok();
    case 'DELETE notifications :id':
      notifications = notifications.filter(n => n.id !== id);
      return ok();
    case 'GET stats':
      return reply({
        totalPets: pets.length,
        adoptedPets: pets.filter(p => p.status === 'Adoptado').length,
        treatmentPets: pets.filter(p => p.status === 'En Tratamiento').length,
        pendingAdoptions: adoptions.filter(a => a.status === 'Pendiente').length,
        totalUsers: users.length,
      });
  }
  return fail(404, 'Ruta no encontrada');
}
