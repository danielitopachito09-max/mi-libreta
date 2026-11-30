import {Pencil, PiggyBank, Plus} from "lucide-react";
import {dateKey, dayName, fmt, monday, shift, savingsGoalCents, type Deposit} from "../lib/ledger";

export function Savings({deposits, onEdit}: {
  deposits: Deposit[];
  onEdit: (deposit: Deposit) => void;
}) {
  const total = deposits.reduce((sum, deposit) => sum + deposit.amount, 0);
  const progress = Math.min(total, savingsGoalCents);
  const percentage = new Intl.NumberFormat("es-VE", {maximumFractionDigits: 2}).format(progress * 100 / savingsGoalCents);
  const remaining = savingsGoalCents - progress;
  const start = monday(dateKey(new Date()));
  const end = shift(start,7);
  const thisWeek = deposits.filter(d=>d.date>=start && d.date<end).reduce((sum,d)=>sum+d.amount,0);
  const byDate = deposits.slice().reverse().sort((a, b) => b.date.localeCompare(a.date));
  return <>
    <section className="fund-card" aria-labelledby="fund-heading">
      <div className="fund-main">
        <div>
          <h2 id="fund-heading">Mi primer fondo</h2>
          <p className="fund-amount">{fmt(total)} <span>USD</span></p>
          <p className="fund-target">Meta de {savingsGoalCents / 100} USD</p>
        </div>
        <span className="fund-pig" aria-hidden="true"><PiggyBank strokeWidth={1.5}/></span>
      </div>
      <progress aria-label="Progreso de mi primer fondo" max={savingsGoalCents} value={progress}
        aria-valuetext={percentage + " % de la meta"} />
      <div className="fund-caption">
        <span>{remaining ? "Te faltan " + fmt(remaining) + " USD" : "¡Llegaste a tu meta!"}</span>
        <strong>{percentage} %</strong>
      </div>
      <div className="fund-caption fund-week"><span>Apartado esta semana</span><strong>{fmt(thisWeek)} USD</strong></div>
    </section>
    <section className="panel" aria-labelledby="deposit-heading">
      <div className="sectionhead"><h2 id="deposit-heading">Mis aportes</h2></div>
      {byDate.length === 0 ? <div className="empty">
        <span className="empty-icon"><PiggyBank size={26} aria-hidden="true"/></span>
        <p>Cuando apartes dinero, toca <strong>Anotar ahorro</strong>.</p>
      </div> : <ul className="deposit-list">
        {byDate.map(deposit => {
          const date = dayName(deposit.date, {day: "numeric", month: "short", year: "numeric"});
          return <li key={deposit.id}>
            <span className="op-icon" aria-hidden="true"><Plus size={16}/></span>
            <div className="deposit-detail"><b>{deposit.note || "Aporte al fondo"}</b><time dateTime={deposit.date}>{date}</time></div>
            <strong className="gain">{fmt(deposit.amount)} USD</strong>
            <button className="icon edit" aria-label={"Editar aporte del " + date + " por " + fmt(deposit.amount) + " USD"}
              onClick={() => onEdit(deposit)}><Pencil size={15}/></button>
          </li>;
        })}
      </ul>}
    </section>
  </>;
}
