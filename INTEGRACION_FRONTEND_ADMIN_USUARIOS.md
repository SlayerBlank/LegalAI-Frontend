# Integración frontend: administración de usuarios y roles

Fecha: 2026-12-01. Proyecto: LegalAI-Frontend, Angular.

## Alcance y contratos verificados

Se implementó creación administrativa de usuarios y edición de rol dentro de la pantalla existente `/gestionusuarios`. No se crearon rutas, no se añadieron dependencias y no se modificaron guards, interceptor JWT, configuración de despliegue ni backend.

Se contrastó `INTEGRACION_ADMIN_USUARIOS_ROLES.md` del backend con `UsuarioController`, `UsuarioCreateRequestDTO`, `UsuarioRoleUpdateRequestDTO`, `UsuarioUpdateRequestDTO`, `UsuarioServiceImplement` y `RolServiceImplement` de la copia local del backend. Los contratos coinciden. Esto no certifica que esa revisión ya esté desplegada en Railway.

| Operación | Método y endpoint | Solicitud | Respuesta utilizada |
|---|---|---|---|
| Alta administrativa | POST `/api/users` | `fullName`, `email`, `password`, `roleId` | `UserResponse`, HTTP 201; sin JWT |
| Cambio de rol | PATCH `/api/users/{id}/role` | Únicamente `roleId` | `UserResponse`, HTTP 200 |
| Edición del nombre | PUT `/api/users/{id}` | `fullName` y correo original `email` | `UserResponse` |
| Catálogo de roles | GET `/api/roles` | Sin cuerpo | `RoleResponse[]` |
| Listado/detalle | GET `/api/users`, GET `/api/users/{id}` | Sin cuerpo | Usuarios reales del servidor |
| Desactivación existente | DELETE `/api/users/{id}` | Sin cuerpo | Se mantiene su flujo y recarga existentes |

`UsuarioService.create(UserCreateRequest)` y `UsuarioService.changeRole(id, UserRoleUpdateRequest)` reutilizan `HttpClient`, `API_BASE_URL` y el interceptor actual. No se llama a `LoginService.register()` ni se almacena una respuesta como nueva sesión. El formulario no envía confirmación de contraseña, estado, nombre del rol ni identificadores de usuario como propiedades adicionales.

## Nuevo usuario

Se añadió el botón **+ Nuevo usuario** bajo el encabezado, en la parte superior izquierda, con la clase de botón principal existente. La tabla, indicadores, columnas, filtros, acciones y paginación se conservan.

El botón abre un diálogo centrado con fondo oscurecido, título, cierre X, Nombre completo, Correo, Contraseña, Confirmar contraseña y selector de Rol. Cancelar y Crear usuario se sitúan al pie. No hay formulario permanente bajo la tabla.

- El catálogo se obtiene de `RolService.list()` cada vez que se abre el alta. LAWYER se selecciona por su **nombre**, usando el ID devuelto por la API. Si no existe LAWYER, el selector queda sin selección y requiere una elección explícita. ADMIN y roles personalizados son opciones válidas.
- Nombre requerido, no compuesto exclusivamente por espacios y máximo 150 caracteres. Correo requerido, formato validado y máximo 150 caracteres.
- Contraseña no vacía, de 8 a 100 caracteres y máximo 72 bytes UTF-8. Se conserva exactamente, incluidos sus espacios. Nombre y correo se envían sin espacios exteriores.
- Ambas contraseñas deben coincidir. Cada campo tiene su propio control Mostrar/Ocultar. La confirmación nunca se envía a la API.
- Se impiden solicitudes duplicadas; los controles y los cierres se bloquean durante carga/envío. Si no hay roles, hay una acción para recargar el catálogo.
- Si el servidor rechaza el alta, el diálogo permanece abierto con sus datos y el mensaje de error. Se muestran errores de validación, correo duplicado, rol inexistente, permisos y conectividad.
- Al recibir éxito, se incorpora el `UserResponse` a la tabla, se recalculan los indicadores, se cierra el diálogo, se limpian los campos y se muestra confirmación.
- Se conservan los filtros existentes. Un usuario nuevo puede quedar fuera del filtro activo; la tabla no inventa datos para hacerlo visible.

## Editar usuario

Se reutiliza la acción existente de edición, acompañada de lápiz. Antes de abrir el diálogo se consultan el detalle vigente y el catálogo de roles.

El diálogo muestra nombre editable, correo de solo lectura, rol actual, selector de nuevo rol y estado de solo lectura. Incluye X, Cancelar y Guardar cambios. La confirmación de cambio de permisos aparece únicamente cuando se elige un rol diferente; es una casilla explícita y se reinicia al cambiar nuevamente la selección.

- El administrador no puede cambiar su propio rol: el selector queda deshabilitado y la lógica de envío también lo impide. Sí puede editar su propio nombre; en ese caso se actualiza el perfil en memoria sin reemplazar el JWT.
- Se preserva el correo original incluso si el modelo de edición fuera alterado desde código.
- Si solo cambia nombre, se envía PUT. Si solo cambia rol, se envía PATCH. Sin cambios no se envían escrituras.
- `roleId` no se envía al PUT. Correo, estado y contraseña no se envían al PATCH.
- El cambio de rol de una cuenta inactiva mantiene su estado: no se implementa reactivación.
- El backend conserva la autoridad sobre restricciones adicionales, incluido el último ADMIN activo. La interfaz muestra el mensaje recibido.

### Resultados parciales y reintentos

Si cambian nombre y rol, se ejecuta primero PUT y después PATCH. Si PUT falla, PATCH no se intenta. Si PUT tiene éxito y PATCH falla, se informa: **«El nombre se guardó, pero el cambio de rol no se confirmó»**, junto al error del servidor.

Ante un error de edición se vuelve a consultar tanto el listado como el detalle del usuario. Se reemplaza el contenido de edición con el estado real recibido y se reinicia la confirmación de permisos. Así no se presenta como aplicado un cambio local ni se reenvía automáticamente un nombre ya guardado. El usuario debe revisar los valores y volver a elegir los cambios pendientes.

Si tampoco se consigue recargar el estado real, el formulario permanece abierto y bloquea Guardar hasta que la acción Recargar recupere los datos. Un error de red puede dejar el resultado de una escritura incierto; la recarga intenta resolverlo antes de permitir un nuevo envío. No se afirma que las dos solicitudes formen una transacción atómica ni se intenta una reversión automática desde Angular.

## Roles, sesión y accesibilidad

- Gestíon de roles protege **ADMIN y LAWYER** frente a renombrado/eliminación desde la interfaz. Los roles asignados continúan protegidos por la lógica existente. Sus descripciones siguen siendo editables conforme al contrato backend.
- El sidebar añade etiqueta localizada para LAWYER. Las tablas y selectores conservan los nombres reales recibidos del backend.
- Se añadieron traducciones ES/EN y se corrigió el texto que afirmaba que el formulario no permitía editar roles. No hubo reemplazo global de USER: las referencias del chat y sus contratos permanecen intactas. La etiqueta heredada USER también se conserva si una respuesta la contiene.
- `authGuard`, `adminGuard` y `jwtInterceptor` no se modificaron. Los errores 401 continúan limpiando la sesión y redirigiendo mediante el interceptor; los 403 se presentan como errores de permisos.
- No se guardan contraseñas en localStorage ni sessionStorage. Durante una creación fallida permanecen únicamente en el estado del formulario para permitir corrección; se limpian al cancelar o completar el alta.
- Se reutiliza `ManagementDialogDirective`, con una opción explícita `managementDialogModal` para los diálogos de Gestión de usuarios. Inhabilita los elementos del fondo con `inert`, bloquea el scroll del documento, mantiene el ciclo de Tab y devuelve el foco al elemento anterior. Al destruirse, restaura el estado previo. La opción queda desactivada por defecto para los otros módulos.
- X, Cancelar y Escape cierran los formularios cuando no hay solicitudes en proceso. No se cierran por pulsar accidentalmente el fondo en creación/edición.

## Archivos creados

- `src/app/models/request/user-create-request.ts`
- `src/app/models/request/user-role-update-request.ts`
- `src/app/shared/management-admin.spec.ts`
- `INTEGRACION_FRONTEND_ADMIN_USUARIOS.md`
- Cinco capturas PNG en `docs/evidencias-admin/` (véase la sección visual).

## Archivos modificados

- `src/app/services/usuario-service.ts`
- `src/app/components/gestion-usuarios/gestion-usuarios.ts`
- `src/app/components/gestion-usuarios/gestion-usuarios.html`
- `src/app/components/gestion-usuarios/gestion-usuarios.css`
- `src/app/components/rol-component/rol-component.ts`
- `src/app/components/dashboard-main/sidebar-component/sidebar-component.html`
- `src/app/shared/management-dialog.directive.ts`
- `src/app/shared/management.spec.ts`
- `src/app/i18n/es.ts`
- `src/app/i18n/en.ts`

Se mantuvieron los modelos `UserResponse` y `RoleResponse`, el servicio de roles y las utilidades de notificación/errores de `ManagementHttpState`. No se agregó un segundo sistema de notificaciones o de formularios.

## Resultados reales de validación

Ejecutado el 2026-12-01, aproximadamente a las 16:35 America/Bogota, con Node.js 24.16.0 y npm 11.13.0, en la carpeta de trabajo indicada por el usuario.

```text
npm test -- --watch=false
Test Files  37 passed (37)
Tests       339 passed (339)
Exit code   0

npm run build -- --configuration production
Application bundle generation complete.
Exit code   0
```

La suite existente de esta copia tiene 304 pruebas; se agregaron **35 casos** en `management-admin.spec.ts`, además de adaptar el contrato de edición en `management.spec.ts`. No se afirma que el número de pruebas de esta copia sea igual al de otras revisiones históricas del frontend.

Cobertura funcional ejercitada: apertura/cierre de modales mediante eventos DOM; catálogo dinámico y LAWYER con ID no fijo; ausencia/fallo de roles; campos obligatorios y correo; límite UTF-8; confirmación y visibilidad de contraseñas; JSON exacto; JWT conservado; prevención de doble envío; errores 400/401/403/404/409/500; reintento; edición solo de nombre/solo rol; confirmación; rol propio; resultado parcial y fallo de recarga; rol de usuario inactivo; actualización de tabla/indicadores; protección de roles fundamentales. Las pruebas existentes siguen cubriendo filtros, desactivación y demás módulos.

El build conserva advertencias de presupuesto:

| Artefacto | Tamaño observado | Umbral de advertencia |
|---|---:|---:|
| Bundle inicial | 751.34 kB | 500 kB |
| `shared/modern-module.css` | 5.71 kB | 4 kB |
| `sidebar-component.css` | 4.79 kB | 4 kB |

No se elevaron presupuestos para ocultar advertencias. No se alcanzaron los umbrales de error configurados. La salida está en `dist/legalai-frontend`; publicación estática bajo `browser` según configuración existente.

Logs de ejecución locales: `%TEMP%/legalai-admin-tests.log` y `%TEMP%/legalai-admin-build.log`. Las pruebas unitarias utilizan transporte HTTP aislado; no escriben en PostgreSQL.

## Evidencia visual

**Estas capturas usan datos ficticios interceptados exclusivamente en Chrome durante la comprobación local. No son evidencias de datos reales ni de un despliegue.** No se introdujeron mocks en los servicios de producción. Se interceptaron todas las llamadas `/api/*` antes de llegar al servidor; la revisión visual solo realizó consultas GET simuladas.

Se revisó Chrome headless en 1440×1000 y 390×844. No se observaron excepciones JavaScript durante el recorrido. En móvil el modal medía 360 px, dentro de un viewport de 390 px; el ancho del documento era también 390 px. Se verificó que el fondo quedara `inert`.

1. [Pantalla principal, escritorio](docs/evidencias-admin/01-usuarios-escritorio.png).
2. [Nuevo usuario, tema claro](docs/evidencias-admin/02-nuevo-usuario-claro.png).
3. [Editar usuario y confirmación de permisos](docs/evidencias-admin/03-editar-usuario-confirmacion.png).
4. [Editar usuario, tema oscuro](docs/evidencias-admin/04-editar-usuario-oscuro.png).
5. [Nuevo usuario, móvil y tema oscuro](docs/evidencias-admin/05-nuevo-usuario-movil-oscuro.png).

## Procedimiento manual desde Angular

Usar un backend local/de pruebas que incluya los contratos documentados, una cuenta ADMIN activa y datos desechables. No se requiere cambiar rutas ni configuración JWT.

1. Ejecutar `npm start` y abrir `http://localhost:4200/usuarios/login`. El proxy existente dirige `/api` al backend local. Iniciar sesión con el administrador de pruebas.
2. Abrir `/gestionusuarios`. Comprobar tabla, filtros e indicadores existentes.
3. Pulsar **Nuevo usuario**. Verificar que los roles procedan de la API y LAWYER quede seleccionado si existe. Probar campos vacíos, correo inválido y contraseñas distintas; el botón no debe permitir el alta.
4. Introducir datos válidos y seleccionar un rol. Comprobar en Network POST `/api/users`, solo las cuatro propiedades admitidas, respuesta 201 y conservación del administrador en el sidebar. No copiar ni capturar el contenido de la contraseña o el JWT.
5. Repetir con correo ocupado para observar 409: el modal debe conservarse. Corregir el correo y volver a intentar, o cancelar.
6. Abrir el lápiz de otro usuario. Modificar únicamente nombre: debe enviarse PUT con nombre y correo original, sin PATCH.
7. Volver a editar, modificar únicamente rol y marcar la confirmación: debe enviarse PATCH con roleId, sin PUT. Comprobar el rol tras recargar.
8. Cambiar ambos campos: deben verse PUT y después PATCH. En un entorno de prueba, provocar un rechazo del PATCH para comprobar mensaje parcial y las consultas GET posteriores. Revisar los datos recargados antes de reintentar.
9. Editar la cuenta propia: debe permitir nombre y bloquear rol. Verificar que cambiar un rol de usuario inactivo no lo reactive.
10. Comprobar desactivación y filtros habituales. En Roles verificar protección de ADMIN/LAWYER. Cerrar los modales por X, Cancelar y Escape; durante una solicitud pendiente no deben cerrarse.
11. Repetir con tema claro/oscuro y viewport móvil. Comprobar Tab/Shift+Tab, restauración de foco y bloqueo del fondo.

## Límites pendientes

- No se ejecutaron altas ni cambios de rol contra backend real o servicios desplegados. La compatibilidad se comprobó contra código/documentación local y contratos HTTP en pruebas aisladas. La prueba integrada de un entorno público queda pendiente de que el backend correspondiente esté desplegado.
- El servidor debe disponer de los roles y datos consistentes con la transición a LAWYER. Esta implementación no migra datos ni crea roles base automáticamente desde Angular.
- No hay reactivación, edición de contraseña de cuentas existentes, revocación nueva de JWT ni transacción atómica que abarque PUT y PATCH.
- La incorporación a la tabla usa el objeto real de la respuesta; se mantienen los filtros, por lo que un resultado puede no verse hasta retirarlos.
- Se conservan las advertencias de tamaño del build. No se realizaron commits, push ni cambios en Railway, Render o PostgreSQL.
