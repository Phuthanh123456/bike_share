SAVEPOINT site3_demo;

-- add
BEGIN
    SP_ADD_TRIP(9999999, 450, 22, 23, 520, 'Subscriber');
END;
/

-- update
BEGIN
    SP_UPDATE_TRIP_INFO(9999999, 900, 'Customer');
END;
/

-- view
SELECT a.trip_id, a.duration, b.subscription_type
FROM TRIP_3A a JOIN TRIP_3B b ON a.trip_id = b.trip_id
WHERE a.trip_id = 9999999;

-- delete
BEGIN SP_DELETE_TRIP(9999999); END;
/

ROLLBACK TO site3_demo;
