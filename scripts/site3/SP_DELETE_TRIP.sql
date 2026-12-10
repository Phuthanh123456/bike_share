CREATE OR REPLACE PROCEDURE SP_DELETE_TRIP (p_trip_id IN NUMBER) AS
BEGIN
    SAVEPOINT site3_delete_trip;
    DELETE FROM TRIP_3B WHERE trip_id = p_trip_id;
    DELETE FROM TRIP_3A WHERE trip_id = p_trip_id;
    IF SQL%ROWCOUNT = 0 THEN
        RAISE_APPLICATION_ERROR(-20003, 'Khong tim thay chuyen di tai Site 3.');
    END IF;
EXCEPTION
    WHEN OTHERS THEN
        ROLLBACK TO site3_delete_trip;
        RAISE;
END;
/
SHOW ERRORS PROCEDURE SP_DELETE_TRIP
