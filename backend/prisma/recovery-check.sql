-- Run only in the isolated restore database.
DO $$
BEGIN
 IF current_database() <> 'priyasaman_restore_test' THEN RAISE EXCEPTION 'Wrong recovery database'; END IF;
 IF (SELECT count(*) FROM information_schema.tables WHERE table_schema IN ('core','auth','catalog','inventory','supplier','purchase','customer','sales','promotion','returns','finance','expense','ownership','accounting','config','system') AND table_type='BASE TABLE') <> 97 THEN RAISE EXCEPTION 'Unexpected table count'; END IF;
 IF (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgname='parent_cap') <> 6 THEN RAISE EXCEPTION 'Missing parent cap triggers'; END IF;
 IF (SELECT count(*) FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) <> 11 THEN RAISE EXCEPTION 'Unexpected migration count'; END IF;
 IF NOT EXISTS (SELECT 1 FROM core.businesss) THEN RAISE EXCEPTION 'No business records'; END IF;
END $$;
SELECT code,display_name FROM core.businesss;
SELECT migration_name,finished_at FROM public._prisma_migrations ORDER BY started_at;
SELECT count(*) AS products FROM catalog.products;
SELECT count(*) AS sales FROM sales.sales;
SELECT count(*) AS journal_entries FROM accounting.journal_entrys;
