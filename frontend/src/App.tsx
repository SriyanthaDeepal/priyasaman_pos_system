//import { Typography } from "@mui/material";
import DashboardPage from "./modules/dashboard";
import MainLayout from "./layouts/MainLayout/MainLayout";


function App() {
  return (
    <MainLayout>
      {(navigate, language, dashboard) => <DashboardPage onNavigate={navigate} language={language} {...dashboard} />}
    </MainLayout>
  );
}

export default App;
