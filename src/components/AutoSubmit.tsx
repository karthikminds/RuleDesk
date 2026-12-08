'use client';

/**
 * A select that submits its form as soon as a choice is made, so filters apply
 * without a separate button. Without JavaScript the form's own button still works.
 */
export default function AutoSubmitSelect(
  props: React.SelectHTMLAttributes<HTMLSelectElement>,
) {
  return (
    <select
      {...props}
      onChange={(e) => {
        const form = e.currentTarget.form;
        if (form) form.requestSubmit();
      }}
    />
  );
}
