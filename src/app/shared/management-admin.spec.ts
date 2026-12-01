import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { GestionUsuariosComponent } from '../components/gestion-usuarios/gestion-usuarios';
import { RolComponent } from '../components/rol-component/rol-component';
import { LoginService } from '../services/login-service';
import { jwtInterceptor } from '../services/jwt.interceptor';
import { UserResponse } from '../models/management';

const catalog = [
  { roleId: 17, name: 'ADMIN', description: null },
  { roleId: 92, name: 'LAWYER', description: null },
  { roleId: 38, name: 'REVIEWER', description: null },
];
const user: UserResponse = {
  userId: 72,
  fullName: 'Persona de prueba',
  email: 'person@example.test',
  roleId: 92,
  roleName: 'LAWYER',
  status: 'ACTIVE',
  createdAt: '2026-12-01T10:00:00',
  updatedAt: '2026-12-01T10:00:00',
};
const admin: UserResponse = { ...user, userId: 1, roleId: 17, roleName: 'ADMIN' };
const session = JSON.stringify({ tokenType: 'Bearer', accessToken: 'admin-test-token' });

describe('Administrative users: real HTTP contracts with isolated transport', () => {
  let http: HttpTestingController;
  let login: LoginService;
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    sessionStorage.setItem('legalai-session', session);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([jwtInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    login = TestBed.inject(LoginService);
    login.currentUser.set(admin);
    login.state.set('authenticated');
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });
  function setup() {
    const f = TestBed.createComponent(GestionUsuariosComponent);
    f.detectChanges();
    http.expectOne('/api/users').flush([user, admin]);
    http.expectOne('/api/roles').flush(catalog);
    f.detectChanges();
    return f;
  }
  function openCreate() {
    const f = setup();
    f.componentInstance.openCreate();
    http.expectOne('/api/roles').flush(catalog);
    f.detectChanges();
    return f;
  }
  function validCreate(c: GestionUsuariosComponent) {
    Object.assign(c.createForm, {
      fullName: ' Nueva Persona ',
      email: 'new@example.test',
      password: 'Clave segura123 ',
      confirmPassword: 'Clave segura123 ',
    });
  }
  function edit(target = user) {
    const f = setup();
    f.componentInstance.openForm(target);
    http.expectOne('/api/users/' + target.userId).flush(target);
    http.expectOne('/api/roles').flush(catalog);
    f.detectChanges();
    return f;
  }
  function reload(value = user) {
    http.expectOne('/api/users').flush([value, admin]);
    http.expectOne('/api/users/72').flush(value);
  }

  it('opens creation with the real button, defaults to dynamic LAWYER and cancels with Escape', async () => {
    const f = setup();
    const button = f.nativeElement.querySelector('header button');
    expect(button.textContent).toContain('Nuevo usuario');
    button.click();
    http.expectOne('/api/roles').flush(catalog);
    await f.whenStable();
    expect(f.componentInstance.createForm.roleId).toBe(92);
    expect(f.nativeElement.querySelector('[role="dialog"]')).not.toBeNull();
    expect(f.nativeElement.querySelector('table')).not.toBeNull();
    const options = [...f.nativeElement.querySelectorAll('[role="dialog"] option')].map(
      (o: any) => o.textContent,
    );
    expect(options).toEqual(expect.arrayContaining(['ADMIN', 'LAWYER', 'REVIEWER']));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await f.whenStable();
    expect(f.nativeElement.querySelector('[role="dialog"]')).toBeNull();
  });
  it('keeps role unselected if LAWYER is absent and never assumes an ID', () => {
    const f = setup();
    const c = f.componentInstance;
    c.openCreate();
    http.expectOne('/api/roles').flush([catalog[0], catalog[2]]);
    expect(c.createForm.roleId).toBeNull();
    validCreate(c);
    c.create();
    http.expectNone((req) => req.method === 'POST');
    c.createForm.roleId = 17;
    c.create();
    const req = http.expectOne('/api/users');
    expect(req.request.body.roleId).toBe(17);
    req.flush(admin);
  });
  it('keeps the form open on role loading failure and can reload its catalog', () => {
    const f = setup();
    const c = f.componentInstance;
    c.openCreate();
    http
      .expectOne('/api/roles')
      .flush({ message: 'No roles' }, { status: 500, statusText: 'Error' });
    expect(c.creating).toBe(true);
    expect(c.roles).toEqual([]);
    c.reloadRoles();
    http.expectOne('/api/roles').flush(catalog);
    expect(c.createForm.roleId).toBe(92);
    expect(c.error).toBe('');
  });
  for (const invalid of [
    { fullName: '   ' },
    { fullName: 'a'.repeat(151) },
    { email: 'not-an-email' },
    { email: '' },
    { password: 'short', confirmPassword: 'short' },
    { password: ' '.repeat(8), confirmPassword: ' '.repeat(8) },
    { password: 'é'.repeat(37), confirmPassword: 'é'.repeat(37) },
    { password: 'a'.repeat(101), confirmPassword: 'a'.repeat(101) },
    { confirmPassword: 'different' },
    { roleId: 777 },
  ]) {
    it(
      'blocks invalid creation fields: ' +
        Object.keys(invalid).join(',') +
        ' ' +
        JSON.stringify(invalid).length,
      () => {
        const c = openCreate().componentInstance;
        validCreate(c);
        Object.assign(c.createForm, invalid);
        expect(c.createValid).toBe(false);
        c.create();
        http.expectNone((req) => req.method === 'POST');
        expect(c.creating).toBe(true);
      },
    );
  }
  it('accepts exactly 72 UTF-8 bytes, sends only the creation DTO and preserves the administrator session', () => {
    const c = openCreate().componentInstance;
    validCreate(c);
    c.createForm.password = c.createForm.confirmPassword = 'é'.repeat(36);
    expect(c.createValid).toBe(true);
    c.create();
    c.create();
    const req = http.expectOne('/api/users');
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.get('Authorization')).toBe('Bearer admin-test-token');
    expect(req.request.body).toEqual({
      fullName: 'Nueva Persona',
      email: 'new@example.test',
      password: 'é'.repeat(36),
      roleId: 92,
    });
    c.close();
    expect(c.creating).toBe(true);
    req.flush({ ...user, userId: 80, email: 'new@example.test' });
    expect(c.users).toHaveLength(3);
    expect(c.activeCount).toBe(3);
    expect(c.creating).toBe(false);
    expect(c.createForm.password).toBe('');
    expect(c.createForm.confirmPassword).toBe('');
    expect(c.notice).not.toBe('');
    expect(sessionStorage.getItem('legalai-session')).toBe(session);
    expect(login.currentUser()).toEqual(admin);
    http.expectNone('/api/auth/register');
    expect(localStorage.getItem('password')).toBeNull();
  });
  for (const status of [400, 401, 403, 404, 409, 500]) {
    it('keeps creation open and displays backend error ' + status, () => {
      const c = openCreate().componentInstance;
      validCreate(c);
      c.create();
      http
        .expectOne('/api/users')
        .flush(
          { message: status === 409 ? 'Correo duplicado' : 'Rol u operación no disponible' },
          { status, statusText: 'Error' },
        );
      expect(c.creating).toBe(true);
      expect(c.error).toContain(String(status));
      expect(c.users).toHaveLength(2);
      expect(c.busy).toBe(false);
      if (status === 401) expect(login.state()).toBe('anonymous');
      else expect(sessionStorage.getItem('legalai-session')).toBe(session);
    });
  }
  it('allows retry after duplicate email and preserves password whitespace', () => {
    const c = openCreate().componentInstance;
    validCreate(c);
    c.create();
    http
      .expectOne('/api/users')
      .flush({ message: 'Correo duplicado' }, { status: 409, statusText: 'Conflict' });
    c.createForm.email = 'other@example.test';
    c.create();
    const req = http.expectOne('/api/users');
    expect(req.request.body.password).toBe('Clave segura123 ');
    req.flush({ ...user, userId: 81 });
    expect(c.creating).toBe(false);
  });
  it('toggles both passwords and clears creation fields on X and Cancel', async () => {
    const f = openCreate();
    const c = f.componentInstance;
    await f.whenStable();
    const toggles = f.nativeElement.querySelectorAll('.password-control button');
    toggles[0].click();
    toggles[1].click();
    await f.whenStable();
    expect(f.nativeElement.querySelector('input[name="password"]').type).toBe('text');
    expect(f.nativeElement.querySelector('input[name="confirmPassword"]').type).toBe('text');
    validCreate(c);
    f.nativeElement.querySelector('.dialog-head button').click();
    await f.whenStable();
    expect(c.creating).toBe(false);
    expect(c.createForm.password).toBe('');
    c.openCreate();
    http.expectOne('/api/roles').flush(catalog);
    await f.whenStable();
    f.nativeElement.querySelector('.dialog .actions button[type="button"]').click();
    await f.whenStable();
    expect(f.nativeElement.querySelector('[role="dialog"]')).toBeNull();
  });
  it('keeps the background inert, traps keyboard focus, locks scrolling and restores focus', async () => {
    const f = setup();
    document.body.appendChild(f.nativeElement);
    const opener: HTMLButtonElement = f.nativeElement.querySelector('header button');
    opener.focus();
    opener.click();
    http.expectOne('/api/roles').flush(catalog);
    await f.whenStable();
    expect(opener.closest('[inert]')).not.toBeNull();
    expect(document.body.style.overflow).toBe('hidden');
    const dialog: HTMLElement = f.nativeElement.querySelector('[role="dialog"]');
    const first: HTMLElement = dialog.querySelector('button')!;
    first.focus();
    first.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }),
    );
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(first);
    f.componentInstance.close();
    await f.whenStable();
    expect(opener.closest('[inert]')).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(document.body.style.overflow).not.toBe('hidden');
    f.destroy();
    f.nativeElement.remove();
  });
  it('changes only name with PUT, never sends roleId or a modified email', () => {
    const c = edit().componentInstance;
    c.editing!.fullName = 'Nuevo nombre';
    c.editing!.email = 'tampered@example.test';
    c.save();
    const req = http.expectOne('/api/users/72');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ fullName: 'Nuevo nombre', email: user.email });
    http.expectNone((req) => req.method === 'PATCH');
    req.flush({ ...user, fullName: 'Nuevo nombre' });
    expect(c.editing).toBeNull();
    expect(c.users[0].fullName).toBe('Nuevo nombre');
  });
  it('does not request anything for an unchanged edit', () => {
    const c = edit().componentInstance;
    c.save();
    http.expectNone((req) => ['PUT', 'PATCH'].includes(req.method));
    expect(c.editing).toBeNull();
  });
  it('requires role confirmation, then sends only PATCH and updates the real response', () => {
    const c = edit().componentInstance;
    c.editing!.roleId = 38;
    c.save();
    http.expectNone((req) => req.method === 'PATCH');
    c.roleConfirmed = true;
    c.save();
    c.save();
    const req = http.expectOne('/api/users/72/role');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ roleId: 38 });
    c.dismiss();
    expect(c.editing).not.toBeNull();
    http.expectNone((req) => req.method === 'PUT');
    req.flush({ ...user, roleId: 38, roleName: 'REVIEWER' });
    expect(c.editing).toBeNull();
    expect(c.users[0].roleName).toBe('REVIEWER');
  });
  it('disables own role changes in DOM and guards programmatic submissions', async () => {
    const f = edit(admin);
    const c = f.componentInstance;
    await f.whenStable();
    expect(f.nativeElement.querySelector('select[name="roleId"]').disabled).toBe(true);
    expect(f.nativeElement.querySelector('input[name="email"]').readOnly).toBe(true);
    c.editing!.roleId = 92;
    c.roleConfirmed = true;
    c.save();
    http.expectNone((req) => ['PUT', 'PATCH'].includes(req.method));
  });
  it('executes name then role and closes only after both succeed', () => {
    const c = edit().componentInstance;
    c.editing!.fullName = 'Changed';
    c.editing!.roleId = 38;
    c.roleConfirmed = true;
    c.save();
    http.expectNone('/api/users/72/role');
    http.expectOne('/api/users/72').flush({ ...user, fullName: 'Changed' });
    expect(c.busy).toBe(true);
    c.close();
    expect(c.editing).not.toBeNull();
    http
      .expectOne('/api/users/72/role')
      .flush({ ...user, fullName: 'Changed', roleId: 38, roleName: 'REVIEWER' });
    expect(c.users[0].fullName).toBe('Changed');
    expect(c.users[0].roleName).toBe('REVIEWER');
    expect(c.editing).toBeNull();
  });
  it('reports partial success and reloads real data after role rejection', () => {
    const c = edit().componentInstance;
    c.editing!.fullName = 'Changed';
    c.editing!.roleId = 38;
    c.roleConfirmed = true;
    c.save();
    http.expectOne('/api/users/72').flush({ ...user, fullName: 'Changed' });
    http
      .expectOne('/api/users/72/role')
      .flush({ message: 'Último ADMIN activo' }, { status: 409, statusText: 'Conflict' });
    reload({ ...user, fullName: 'Changed' });
    expect(c.error).toContain('El nombre se guardó');
    expect(c.error).toContain('Último ADMIN activo');
    expect(c.editing!.fullName).toBe('Changed');
    expect(c.editing!.roleId).toBe(92);
    expect(c.users[0].fullName).toBe('Changed');
    expect(c.roleConfirmed).toBe(false);
    c.editing!.roleId = 38;
    c.roleConfirmed = true;
    c.save();
    http.expectNone((req) => req.method === 'PUT');
    http
      .expectOne('/api/users/72/role')
      .flush({ ...user, fullName: 'Changed', roleId: 38, roleName: 'REVIEWER' });
  });
  it('skips role mutation when name fails and reports the backend error', () => {
    const c = edit().componentInstance;
    c.editing!.fullName = 'Changed';
    c.editing!.roleId = 38;
    c.roleConfirmed = true;
    c.save();
    http
      .expectOne('/api/users/72')
      .flush({ message: 'Nombre inválido' }, { status: 400, statusText: 'Bad Request' });
    reload();
    http.expectNone((req) => req.method === 'PATCH');
    expect(c.error).toContain('Nombre inválido');
    expect(c.error).not.toContain('El nombre se guardó');
  });
  it('blocks retry after recovery failure until the real state is reloaded', () => {
    const c = edit().componentInstance;
    c.editing!.roleId = 38;
    c.roleConfirmed = true;
    c.save();
    http
      .expectOne('/api/users/72/role')
      .flush({ message: 'Fallo' }, { status: 500, statusText: 'Error' });
    const detail = http.expectOne('/api/users/72');
    http.expectOne('/api/users').flush({}, { status: 500, statusText: 'Error' });
    expect(detail.cancelled).toBe(true);
    expect(c.needsReload).toBe(true);
    c.save();
    http.expectNone((req) => req.method === 'PATCH');
    c.reloadEditing();
    reload();
    expect(c.needsReload).toBe(false);
    expect(c.editing!.roleId).toBe(92);
  });
  it('protects ADMIN and LAWYER without treating chat USER as a fundamental role', () => {
    const f = TestBed.createComponent(RolComponent);
    f.detectChanges();
    http.expectOne('/api/roles').flush(catalog);
    http.expectOne('/api/users').flush([]);
    expect(f.componentInstance.canRemove(catalog[0])).toBe(false);
    expect(f.componentInstance.canRemove(catalog[1])).toBe(false);
    expect(f.componentInstance.lockedName(catalog[1])).toBe(true);
    expect(f.componentInstance.fundamental({ ...catalog[2], name: 'USER' })).toBe(false);
  });
  it('closes the edit modal with X, Cancel and Escape and resets permission confirmation', async () => {
    const f = edit();
    const c = f.componentInstance;
    for (const action of ['x', 'cancel', 'escape']) {
      await f.whenStable();
      if (action === 'x') f.nativeElement.querySelector('.dialog-head button').click();
      else if (action === 'cancel')
        f.nativeElement.querySelector('.dialog .actions button[type="button"]').click();
      else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await f.whenStable();
      expect(f.nativeElement.querySelector('[role="dialog"]')).toBeNull();
      expect(c.roleConfirmed).toBe(false);
      if (action !== 'escape') {
        c.openForm(user);
        http.expectOne('/api/users/72').flush(user);
        http.expectOne('/api/roles').flush(catalog);
      }
    }
  });
  it('changes an inactive user role without reactivation and reloads after a nonexistent role error', () => {
    const inactive = { ...user, status: 'INACTIVE' };
    const c = edit(inactive).componentInstance;
    c.editing!.roleId = 38;
    c.roleConfirmed = true;
    c.save();
    http
      .expectOne('/api/users/72/role')
      .flush({ message: 'Rol no encontrado' }, { status: 404, statusText: 'Not Found' });
    reload(inactive);
    expect(c.error).toContain('Rol no encontrado');
    expect(c.editing!.status).toBe('INACTIVE');
    c.editing!.roleId = 17;
    c.roleConfirmed = true;
    c.save();
    const req = http.expectOne('/api/users/72/role');
    expect(req.request.body).toEqual({ roleId: 17 });
    req.flush({ ...inactive, roleId: 17, roleName: 'ADMIN' });
    expect(c.users[0].status).toBe('INACTIVE');
    expect(c.inactiveCount).toBe(1);
  });
  it('updates the administrator own name without changing the role or JWT', () => {
    const c = edit(admin).componentInstance;
    c.editing!.fullName = 'Admin actualizado';
    c.save();
    const req = http.expectOne('/api/users/1');
    expect(req.request.body).toEqual({ fullName: 'Admin actualizado', email: admin.email });
    req.flush({ ...admin, fullName: 'Admin actualizado' });
    expect(login.currentUser()?.fullName).toBe('Admin actualizado');
    expect(sessionStorage.getItem('legalai-session')).toBe(session);
    http.expectNone((req) => req.method === 'PATCH');
  });
});
