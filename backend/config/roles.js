export const ROLES = Object.freeze({
  ADMINISTRATIVE: 'Administrative',
  APPROVER: 'Approver',
  ENGINEER: 'Engineer',
  SUPERVISOR: 'Supervisor',
  AUDITOR: 'Read-only/Auditor',
});

export const ROLE_LIST = Object.freeze(Object.values(ROLES));
