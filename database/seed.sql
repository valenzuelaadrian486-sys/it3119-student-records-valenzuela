insert into public.department (department_name)
values ('College of Computing Studies')
on conflict (department_name) do nothing;

insert into public.courses
  (course_code, course_name, department_id)
select 'BSIT', 'Bachelor of Science in Information Technology', 1
from public.department
where department_name = 'College of Computing Studies'
on conflict (course_code) do nothing;

insert into public.students
  (student_no, first_name, last_name, year_level, email, course, course_id)
select '2026-001', 'Juan', 'Dela Cruz', 1,
       'juan.delacruz@email.com', 'BSIT', 1
from public.courses where course_code = 'BSIT'
on conflict (student_no) do nothing;

select s.student_no, s.first_name, c.course_code,
       d.department_name
from public.students s
left join public.courses c on c.course_id = s.course_id
left join public.department d on d.department_id = c.department_id
where s.student_no = '2026-001';

