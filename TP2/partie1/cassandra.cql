-- Keyspace répliqué sur 3 nœuds du datacenter dc1
CREATE KEYSPACE IF NOT EXISTS tp2
  WITH replication = {'class': 'NetworkTopologyStrategy', 'dc1': 3};

USE tp2;

CREATE TABLE IF NOT EXISTS etudiants (
  id int PRIMARY KEY,
  nom text,
  prenom text
);

INSERT INTO etudiants (id, nom, prenom) VALUES (1, 'Sow', 'Lamine');
INSERT INTO etudiants (id, nom, prenom) VALUES (2, 'Diallo', 'Awa');
INSERT INTO etudiants (id, nom, prenom) VALUES (3, 'Martin', 'Leo');

SELECT * FROM etudiants;
