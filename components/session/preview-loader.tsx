import styles from "./preview-loader.module.css";

export function PreviewLoader({label,full=false}:{label:string;full?:boolean}){
  return <div role="status" className={full?styles.loader+" "+styles.full:styles.loader}>
    {full&&<svg aria-hidden="true" width="86" height="58" viewBox="0 0 86 58" fill="none" stroke="var(--accent)" strokeWidth="1.5" strokeLinejoin="round">
      <path d="M3 54V4h80v50H3Zm0-19h80M3 39h80M3 21h80M23 4v17M43 4v17M63 4v17M23 39v15M63 39v15M43 39v15"/>
      <path d="M49 35v-6a3 3 0 0 1 6 0M60 35h-7M9 32h10v3H9zM30 43h6m14 0h6" strokeLinecap="round"/>
    </svg>}
    <span className="font-medium">{label}</span>
    <span aria-hidden="true" className={styles.track}/>
  </div>;
}
