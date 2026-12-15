# Huellitas Bolivia

Sistema web de adopción de mascotas: catálogo de rescatados, solicitudes de adopción, historial médico y seguimiento, con permisos por rol.

**[Ver demo en vivo](https://martin0588.github.io/huellitas-bolivia/)** · entra con `admin` / `123`

![Pantalla de inicio](docs/inicio.png)

## Funcionalidades

| Rol | Puede |
|---|---|
| Administrador | Gestionar usuarios, resolver solicitudes, publicar avisos y ver reportes |
| Veterinario | Editar notas médicas y registrar tratamientos |
| Voluntario | Gestionar mascotas, registrar seguimientos y editar datos de adoptantes |
| Adoptante | Explorar el catálogo, solicitar adopciones y consultar su estado |

También incluye registro con verificación por correo y recuperación de contraseña mediante código.

## Tecnologías

React 19 · TypeScript · Vite · Tailwind CSS 4 · Express · MySQL · Nodemailer

## Puesta en marcha

Requiere Node.js 22 o superior.

```bash
npm install
cp .env.example .env   # completar AUTH_SECRET y los datos de MySQL
npm run dev            # http://localhost:3000
```

Las tablas se crean al arrancar. También puedes importar `database/huellitas_bolivia.sql`, que trae datos de ejemplo.

- **Sin MySQL**, la aplicación usa datos de demostración en memoria, que se pierden al cerrarla.
- **Sin correo configurado**, los códigos de verificación se muestran en la consola del servidor.

### Cuentas de demostración

| Usuario | Contraseña | Rol |
|---|---|---|
| `admin` | `123` | Administrador |
| `vet` | `123` | Veterinario |
| `vol` | `123` | Voluntario |
| `adopt` | `123` | Adoptante |

Son solo para desarrollo: cambia estas contraseñas antes de exponer el servidor a una red.

## Comandos

| Comando | Acción |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Compila la interfaz en `dist/` |
| `npm run build:demo` | Compila la demo sin servidor |
| `npm start` | Sirve la versión compilada |
| `npm run lint` | Comprueba los tipos |
| `npm test` | Pruebas de la API |

## Estructura

```
server.ts          API y servidor web
server/security.ts Contraseñas, sesiones y límite de intentos
src/components/    Navegación y pantallas de acceso
src/demo/          Datos de ejemplo y API simulada de la demo
src/modules/       Mascotas, adopciones, seguimiento, usuarios y reportes
database/          Esquema y datos de ejemplo
tests/             Pruebas de la API
```

## Seguridad

- Contraseñas con `scrypt` y sal única. Las antiguas en texto plano se migran al iniciar sesión.
- Sesiones firmadas que caducan a las 8 horas.
- Permisos comprobados en el servidor en cada petición.
- Límite de intentos en el acceso y en los códigos.
