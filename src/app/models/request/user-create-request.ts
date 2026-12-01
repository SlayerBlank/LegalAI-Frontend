/** POST /api/users: administrative creation; never returns or replaces a JWT. */
export interface UserCreateRequest {
  fullName: string;
  email: string;
  password: string;
  roleId: number;
}
