import { Location } from ".";

export type StudentOwing = {
  enrolment_id: string;
  amount_outstanding: number;
  amount_before_discount: number;
  discount_amount: number;
  student_id: string;
  student_name: string;
  student_first_name: string;
  student_last_name: string;
  student_mobile: string;
  parents: {
    name: string;
    first_name: string;
    last_name: string;
    phone: string;
  }[];
  term_id: string;
  term_name: number;
  term_year: number;
  term_label: string;
  term_start_date: string;
  term_end_date: string;
  subject_name: string;
  grade: number;
  location: Location;
  day_of_week: string;
  start_time: string;
  tutor: string;
  sent_templates: string[];
};
