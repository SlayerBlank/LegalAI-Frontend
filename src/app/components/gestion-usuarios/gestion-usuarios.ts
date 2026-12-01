import { Component, HostListener, OnInit, inject } from '@angular/core';
import { FormsModule, Validators, FormControl } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { UserResponse, RoleResponse } from '../../models/management';
import { UsuarioService } from '../../services/usuario-service';
import { RolService } from '../../services/rol-service';
import { LoginService } from '../../services/login-service';
import { managementError, ManagementHttpState } from '../../shared/management-http-state';
import { ManagementDialogDirective } from '../../shared/management-dialog.directive';
import { I18N_PIPES } from '../../shared/i18n/i18n.pipes';
import { I18nService } from '../../services/i18n.service';
@Component({
  selector: 'app-gestion-usuarios',
  standalone: true,
  imports: [FormsModule, RouterLink, ManagementDialogDirective, ...I18N_PIPES],
  templateUrl: './gestion-usuarios.html',
  styleUrls: [
    '../../shared/management.css',
    '../../shared/modern-module.css',
    './gestion-usuarios.css',
  ],
})
export class GestionUsuariosComponent extends ManagementHttpState<UserResponse> implements OnInit {
  private readonly api = inject(UsuarioService);
  private readonly roleApi = inject(RolService);
  private readonly login = inject(LoginService);
  private readonly i18n = inject(I18nService);
  users: UserResponse[] = [];
  roles: RoleResponse[] = [];
  creating = false;
  showPassword = false;
  showConfirmation = false;
  roleConfirmed = false;
  needsReload = false;
  private original: UserResponse | null = null;
  createForm = this.emptyCreateForm();

  private emptyCreateForm() {
    return {
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
      roleId: null as number | null,
    };
  }
  get modalOpen() {
    return this.creating || !!this.editing || !!this.selected || !!this.pending;
  }
  get createValid() {
    const f = this.createForm;
    return (
      !!f.fullName.trim() &&
      f.fullName.length <= 150 &&
      !!f.email.trim() &&
      f.email.trim().length <= 150 &&
      !Validators.email(new FormControl(f.email.trim())) &&
      !!f.password.trim() &&
      f.password.length >= 8 &&
      f.password.length <= 100 &&
      new TextEncoder().encode(f.password).length <= 72 &&
      f.password === f.confirmPassword &&
      this.validRole(f.roleId)
    );
  }
  private validRole(id: number | null) {
    return id !== null && Number.isInteger(id) && id > 0 && this.roles.some((r) => r.roleId === id);
  }
  get ownRole() {
    return this.editing?.userId === this.login.currentUser()?.userId;
  }
  get roleChanged() {
    return !!this.editing && !!this.original && this.editing.roleId !== this.original.roleId;
  }
  get hasChanges() {
    return (
      !!this.editing &&
      !!this.original &&
      (this.editing.fullName.trim() !== this.original.fullName || this.roleChanged)
    );
  }
  openCreate() {
    if (this.busy || this.loading || this.modalOpen) return;
    this.createForm = this.emptyCreateForm();
    this.showPassword = this.showConfirmation = false;
    this.creating = true;
    this.reloadRoles();
  }
  reloadRoles() {
    if (this.busy || this.loading) return;
    this.roles = [];
    this.run(this.roleApi.list(), 'busy', (roles) => {
      this.roles = roles;
      if (this.creating) {
        this.createForm.roleId =
          roles.find((r) => r.roleId === this.createForm.roleId)?.roleId ??
          roles.find((r) => r.name.toUpperCase() === 'LAWYER')?.roleId ??
          null;
      }
    });
  }
  create() {
    if (!this.creating || this.busy || this.loading) return;
    if (!this.createValid) {
      this.error = this.i18n.t('users.invalidCreate');
      return;
    }
    const f = this.createForm;
    this.run(
      this.api.create({
        fullName: f.fullName.trim(),
        email: f.email.trim(),
        password: f.password,
        roleId: f.roleId!,
      }),
      'busy',
      (value) => {
        this.users = [...this.users.filter((u) => u.userId !== value.userId), value];
        this.creating = false;
        this.createForm = this.emptyCreateForm();
        this.showPassword = this.showConfirmation = false;
        this.resetPage();
        this.notice = this.i18n.t('users.createdNotice');
      },
    );
  }
  override close() {
    if (this.busy || this.loading) return;
    super.close();
    this.creating = false;
    this.createForm = this.emptyCreateForm();
    this.showPassword = this.showConfirmation = false;
    this.original = null;
    this.roleConfirmed = false;
    this.needsReload = false;
    this.error = '';
  }
  ngOnInit() {
    this.load();
  }
  load() {
    if (this.loading || this.busy || this.modalOpen) return;
    this.users = [];
    this.roles = [];
    this.resetPage();
    this.run(
      forkJoin({ users: this.api.list(), roles: this.roleApi.list() }),
      'loading',
      (value) => {
        this.users = value.users;
        this.roles = value.roles;
      },
    );
  }
  get activeCount() {
    return this.users.filter((u) => u.status === 'ACTIVE').length;
  }
  get inactiveCount() {
    return this.users.filter((u) => u.status === 'INACTIVE').length;
  }
  get filtered() {
    const q = this.query.trim().toLocaleLowerCase();
    return this.users.filter(
      (u) =>
        (!this.filter || u.status === this.filter) &&
        (!this.secondaryFilter || String(u.roleId) === this.secondaryFilter) &&
        `${u.fullName} ${u.email}`.toLocaleLowerCase().includes(q),
    );
  }
  canDeactivate(user: UserResponse) {
    return (
      user.status === 'ACTIVE' &&
      user.roleName.toUpperCase() !== 'ADMIN' &&
      user.userId !== this.login.currentUser()?.userId
    );
  }
  openForm(user: UserResponse) {
    if (this.busy || this.loading) return;
    this.selected = null;
    this.run(
      forkJoin({ user: this.api.get(user.userId), roles: this.roleApi.list() }),
      'busy',
      (value) => {
        this.roles = value.roles;
        this.original = { ...value.user };
        this.editing = { ...value.user };
        this.roleConfirmed = false;
        this.needsReload = false;
      },
    );
  }
  showDetail(user: UserResponse) {
    if (this.busy || this.loading) return;
    this.run(this.api.get(user.userId), 'busy', (value) => (this.selected = value));
  }
  save() {
    if (!this.editing || !this.original || this.busy || this.loading || this.needsReload) return;
    const user = { ...this.editing };
    const original = { ...this.original };
    const nameChanged = user.fullName.trim() !== original.fullName;
    const roleChanged = user.roleId !== original.roleId;
    if (!user.fullName.trim() || user.fullName.length > 150 || !this.validRole(user.roleId)) return;
    if (roleChanged && (this.ownRole || !this.roleConfirmed)) return;
    if (!nameChanged && !roleChanged) {
      this.close();
      return;
    }
    let nameSaved = false;
    const nameRequest = nameChanged
      ? this.api.update(user.userId, { fullName: user.fullName.trim(), email: original.email })
      : of(original);
    // One ordered operation: do not change permissions if the name request failed.
    const request = nameRequest.pipe(
      switchMap((value) => {
        nameSaved = nameChanged;
        return roleChanged ? this.api.changeRole(user.userId, { roleId: user.roleId }) : of(value);
      }),
      map((value) => ({ ok: true as const, value })),
      catchError((error) =>
        this.readUserState(user.userId).pipe(
          map((state) => ({ ok: false as const, error, nameSaved, state })),
        ),
      ),
    );
    this.run(request, 'busy', (result) => {
      if (result.ok) {
        this.users = this.users.map((u) => (u.userId === result.value.userId ? result.value : u));
        if (result.value.userId === this.login.currentUser()?.userId)
          this.login.currentUser.set(result.value);
        this.editing = this.original = null;
        this.roleConfirmed = false;
        this.resetPage();
        this.notice = this.i18n.t('users.updatedNotice');
      } else {
        this.applyUserState(result.state);
        this.error =
          (result.nameSaved ? this.i18n.t('users.partialSave') + ' ' : '') +
          managementError(result.error) +
          (this.needsReload
            ? ' ' + this.i18n.t('users.reloadRequired')
            : ' ' + this.i18n.t('users.reloaded'));
      }
    });
  }
  private readUserState(id: number) {
    return forkJoin({ users: this.api.list(), user: this.api.get(id) }).pipe(
      catchError(() => of(null)),
    );
  }
  private applyUserState(state: { users: UserResponse[]; user: UserResponse } | null) {
    this.needsReload = !state;
    this.roleConfirmed = false;
    if (state) {
      this.users = state.users;
      this.original = { ...state.user };
      this.editing = { ...state.user };
      this.resetPage();
    }
  }
  reloadEditing() {
    if (!this.editing || this.busy || this.loading) return;
    this.run(this.readUserState(this.editing.userId), 'busy', (state) => {
      this.applyUserState(state);
      this.error = this.i18n.t(state ? 'users.reloaded' : 'users.reloadRequired');
    });
  }
  confirmDeactivate(user: UserResponse) {
    if (this.busy || this.loading || !this.canDeactivate(user)) return;
    this.error = '';
    this.pending = user;
  }
  deactivate() {
    if (!this.pending || this.busy || !this.canDeactivate(this.pending)) return;
    const id = this.pending.userId;
    this.run(this.api.deactivate(id), 'busy', () => {
      this.pending = null;
      this.users = this.users.filter((u) => u.userId !== id);
      this.resetPage();
      // Leer la respuesta definitiva sin inventar updatedAt ni otros campos.
      this.run(
        this.api.list(),
        'loading',
        (rows) => {
          this.users = rows;
          this.notice = this.i18n.t('users.deactivatedNotice');
        },
        () => (this.users = []),
      );
    });
  }
  @HostListener('document:keydown.escape') dismiss() {
    this.close();
  }
}
