"use client";

import { useState, useEffect, useCallback } from "react";
import { useAsync } from "@/hooks/use-async";
import ClassesList from "./_components/classes-list";
import ClassDialog from "./_components/class-dialog";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ClassTimeWithSubjectAndTutor,
  EmployeeInfo,
  SubjectOffering,
} from "@/lib/api/types";
import { LoadingBar } from "@/components/loading-bar";
import { subjectService } from "@/lib/services";
import { classService } from "@/lib/services";
import { employeeService } from "@/lib/services";

const ClassesPage = () => {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingClass, setEditingClass] =
    useState<ClassTimeWithSubjectAndTutor | null>(null);
  const [deletingClass, setDeletingClass] =
    useState<ClassTimeWithSubjectAndTutor | null>(null);
  const [classes, setClasses] = useState<ClassTimeWithSubjectAndTutor[]>([]);
  const [subjectOfferings, setSubjectOfferings] = useState<SubjectOffering[]>(
    [],
  );
  const [tutors, setTutors] = useState<EmployeeInfo[]>([]);

  const { run, isPending } = useAsync();

  const fetchClasses = useCallback(() => {
    run(async () => {
      const data = await classService.getClassTimesAsync();
      setClasses(data);
    });
  }, [run]);

  useEffect(() => {
    async function fetchSubjects() {
      const fetchedSubjects = await subjectService.getSubjectOfferingsAsync();
      setSubjectOfferings(fetchedSubjects);
    }
    async function fetchTutors() {
      const fetchedTutors = await employeeService.getTutorsAsync();
      setTutors(fetchedTutors);
    }

    fetchSubjects();
    fetchTutors();
    fetchClasses();
  }, [fetchClasses]);

  const handleAdd = () => {
    setEditingClass(null);
    setDialogOpen(true);
  };

  const handleEdit = (classTime: ClassTimeWithSubjectAndTutor) => {
    setEditingClass(classTime);
    setDialogOpen(true);
  };

  const handleDelete = (classTime: ClassTimeWithSubjectAndTutor) => {
    setDeletingClass(classTime);
  };

  const handleConfirmDelete = () => {
    if (!deletingClass) return;

    run(async () => {
      await classService.deleteClassAsync(deletingClass.class_id);
      const data = await classService.getClassTimesAsync();
      setClasses(data);
      setDeletingClass(null);
    });
  };

  const handleSave = async () => {
    setDialogOpen(false);
    fetchClasses();
  };

  return (
    <div className="gap-y-4">
      <LoadingBar isLoading={isPending} />

      <div className="mb-4 flex justify-end">
        <Button onClick={handleAdd} className="gap-2">
          <Plus className="size-4" />
          Add Class
        </Button>
      </div>

      <ClassesList
        classes={classes}
        tutors={tutors}
        onEdit={handleEdit}
        onDelete={handleDelete}
      />

      <Dialog
        open={deletingClass !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingClass(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete class?</DialogTitle>
            <DialogDescription>
              <p>
                This permanently deletes the class and its attendance records.
              </p>
              <p className="mt-2">
                This is not the same as ARCHIVING the class. Go to edit to set
                the class to Inactive.{" "}
              </p>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeletingClass(null)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={isPending}
            >
              Delete class
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ClassDialog
        key={editingClass?.class_id ?? "new"}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        classTime={editingClass}
        subjectOfferings={subjectOfferings}
        tutors={tutors}
        onSave={handleSave}
      />
    </div>
  );
};

export default ClassesPage;
