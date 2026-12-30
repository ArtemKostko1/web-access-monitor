export interface Department {
  id: number;
  name: string;
}

export interface DepartmentEmployee {
  id: number;
  fullName: string;
  username: string;
  roleTitle: string;
  blocked: boolean;
}
