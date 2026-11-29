
import styles from "./Spinner.module.css"

export function Spinner() {
  // const sizeClasses = {
  //   sm: 'h-4 w-4 border-2',
  //   md: 'h-8 w-8 border-3',
  //   lg: 'h-12 w-12 border-4',
  // };

  return (
    <div className="">
      <div
        className={styles.spinner}
        role="status"
        aria-label="loading"
      />
    </div>
  );
}
